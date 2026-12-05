// Integração com Google Agenda (e outras agendas compatíveis com iCal).
// 1) Sistema -> Google: link privado .ics por usuário, que o Google Agenda assina ("Adicionar agenda > Do URL").
// 2) Google -> Sistema: o "endereço secreto no formato iCal" da agenda Google é lido periodicamente
//    e os eventos aparecem na Agenda do sistema (somente leitura; edite no Google).
import crypto from 'node:crypto';
import ICAL from 'ical.js';
import { db, audit } from './db.js';
import { HttpError } from './errors.js';

export const TZ = process.env.AGENDA_TZ || 'America/Sao_Paulo';
const ALLOWED_HOSTS = [/^calendar\.google\.com$/, /^outlook\.office365\.com$/, /^outlook\.live\.com$/, /^p\d+-caldav\.icloud\.com$/, /(^|\.)icloud\.com$/,
  ...String(process.env.CALENDAR_EXTRA_HOSTS || '').split(',').map((h) => h.trim()).filter(Boolean).map((h) => new RegExp(`^${h.replace(/\./g, '\\.')}$`))];

export function migrateCalendar() {
  db.exec(`CREATE TABLE IF NOT EXISTS calendar_feeds (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    url TEXT NOT NULL,
    business TEXT NOT NULL DEFAULT 'grupo',
    created_by INTEGER,
    last_sync_at TEXT,
    last_error TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);
  const cols = new Set(db.prepare('PRAGMA table_info(users)').all().map((c) => c.name));
  if (!cols.has('calendar_token')) db.exec('ALTER TABLE users ADD COLUMN calendar_token TEXT');
  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_users_caltoken ON users(calendar_token)');
  db.exec('CREATE INDEX IF NOT EXISTS idx_events_feed ON events(feed_id, external_uid)');
}

// ---------- Fuso horário ----------
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
function zoned(date) {
  const p = Object.fromEntries(fmt.formatToParts(date).map((x) => [x.type, x.value]));
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}
/** Date (UTC) -> "AAAA-MM-DDTHH:MM" no fuso da agenda. */
export function toLocal(date) {
  const z = zoned(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${z.y}-${pad(z.m)}-${pad(z.d)}T${pad(z.h)}:${pad(z.mi)}`;
}
/** "AAAA-MM-DDTHH:MM" no fuso da agenda -> Date (UTC). */
export function fromLocal(s) {
  const [d, t = '00:00'] = String(s).split('T');
  const [y, m, day] = d.split('-').map(Number);
  const [h, mi] = t.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, day, h, mi);
  const z = zoned(new Date(guess));
  const offset = Date.UTC(z.y, z.m - 1, z.d, z.h, z.mi) - guess;
  return new Date(guess - offset);
}

// ---------- Exportação (.ics) ----------
const esc = (s) => String(s ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const utcStamp = (d) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
function fold(line) {
  const out = [];
  let rest = line;
  while (Buffer.byteLength(rest) > 74) {
    let cut = 74;
    while (Buffer.byteLength(rest.slice(0, cut)) > 74) cut--;
    out.push(rest.slice(0, cut));
    rest = ' ' + rest.slice(cut);
  }
  out.push(rest);
  return out.join('\r\n');
}

export function buildIcs({ host, business, calName }) {
  const bw = business ? 'AND business = ?' : '';
  const bp = business ? [business] : [];
  const from = new Date(Date.now() - 90 * 86400000).toISOString().slice(0, 10);
  const events = db.prepare(`SELECT * FROM events WHERE feed_id IS NULL AND substr(start_at,1,10) >= ? ${bw} ORDER BY start_at`).all(from, ...bp);
  const meetings = db.prepare(`SELECT * FROM meetings WHERE date >= ? AND status <> 'cancelada' ${bw}`).all(from, ...bp);
  const now = utcStamp(new Date());
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ecossistema Gika 360//Agenda//PT-BR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH',
    `X-WR-CALNAME:${esc(calName)}`, `X-WR-TIMEZONE:${TZ}`, 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const e of events) {
    const start = fromLocal(e.start_at);
    const end = e.end_at ? fromLocal(e.end_at) : new Date(start.getTime() + 60 * 60000);
    L.push('BEGIN:VEVENT', `UID:evento-${e.id}@${host}`, `DTSTAMP:${now}`, `DTSTART:${utcStamp(start)}`, `DTEND:${utcStamp(end > start ? end : new Date(start.getTime() + 3600000))}`,
      `SUMMARY:${esc(e.title)}`, ...(e.notes ? [`DESCRIPTION:${esc(e.notes)}`] : []),
      `STATUS:${e.status === 'cancelado' ? 'CANCELLED' : 'CONFIRMED'}`, `LAST-MODIFIED:${utcStamp(new Date(String(e.updated_at).replace(' ', 'T') + 'Z'))}`, 'END:VEVENT');
  }
  for (const m of meetings) {
    const d = m.date.replace(/-/g, '');
    const next = new Date(Date.parse(m.date + 'T00:00:00Z') + 86400000).toISOString().slice(0, 10).replace(/-/g, '');
    L.push('BEGIN:VEVENT', `UID:reuniao-${m.id}@${host}`, `DTSTAMP:${now}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${esc('Reunião: ' + m.title)}`, ...(m.participants ? [`DESCRIPTION:${esc('Participantes: ' + m.participants)}`] : []), 'END:VEVENT');
  }
  L.push('END:VCALENDAR');
  return L.map(fold).join('\r\n') + '\r\n';
}

export function userByToken(token) {
  if (!/^[A-Za-z0-9_-]{30,}$/.test(token || '')) return null;
  return db.prepare('SELECT * FROM users WHERE calendar_token = ? AND active = 1').get(token);
}
export function newToken(userId) {
  const token = crypto.randomBytes(24).toString('base64url');
  db.prepare('UPDATE users SET calendar_token = ? WHERE id = ?').run(token, userId);
  return token;
}

// ---------- Importação (Google -> sistema) ----------
export function normalizeFeedUrl(raw) {
  let s = String(raw || '').trim().replace(/^webcal:\/\//i, 'https://');
  let u;
  try {
    u = new URL(s);
  } catch {
    throw new HttpError(400, 'Endereço inválido.', { url: 'Cole o endereço completo da agenda (começando com https://).' });
  }
  if (u.protocol !== 'https:') throw new HttpError(400, 'Use um endereço https://', { url: 'Use um endereço https://' });
  if (!ALLOWED_HOSTS.some((re) => re.test(u.hostname))) {
    throw new HttpError(400, 'Endereço não reconhecido.', { url: 'Use o “Endereço secreto no formato iCal” do Google Agenda (calendar.google.com), Outlook ou iCloud.' });
  }
  return u.toString();
}

function occurrences(text, fromDate, toDate) {
  let comp;
  try {
    comp = new ICAL.Component(ICAL.parse(text));
  } catch {
    throw new Error('O endereço não retornou uma agenda válida (.ics).');
  }
  for (const tz of comp.getAllSubcomponents('vtimezone')) {
    try { ICAL.TimezoneService.register(new ICAL.Timezone(tz)); } catch { /* fuso já registrado */ }
  }
  const vevents = comp.getAllSubcomponents('vevent');
  const exceptions = new Map();
  for (const v of vevents) if (v.hasProperty('recurrence-id')) {
    const uid = v.getFirstPropertyValue('uid');
    if (!exceptions.has(uid)) exceptions.set(uid, []);
    exceptions.get(uid).push(v);
  }
  const out = [];
  const toItem = (ev, start, end, key) => {
    if (String(ev.component.getFirstPropertyValue('status') || '').toUpperCase() === 'CANCELLED') return;
    const allDay = start.isDate;
    const s = allDay ? `${start.toString().slice(0, 10)}T00:00` : toLocal(start.toJSDate());
    const e = end ? (allDay ? null : toLocal(end.toJSDate())) : null;
    out.push({ uid: key, title: ev.summary || '(sem título)', start_at: s, end_at: e && e > s ? e : null, allDay, description: ev.description || '', location: ev.location || '' });
  };
  for (const v of vevents) {
    if (v.hasProperty('recurrence-id')) continue;
    const ev = new ICAL.Event(v);
    const uid = ev.uid || crypto.createHash('sha1').update(v.toString()).digest('hex');
    for (const ex of exceptions.get(uid) || []) {
      try { ev.relateException(new ICAL.Event(ex)); } catch { /* exceção inválida */ }
    }
    if (ev.isRecurring()) {
      const it = ev.iterator();
      let next;
      let guard = 0;
      while ((next = it.next()) && guard++ < 3000) {
        const jd = next.toJSDate();
        if (jd > toDate) break;
        const det = ev.getOccurrenceDetails(next);
        if (det.endDate.toJSDate() < fromDate) continue;
        toItem(det.item, det.startDate, det.endDate, `${uid}|${next.toString()}`);
      }
    } else {
      if (!ev.startDate) continue;
      const endJs = (ev.endDate || ev.startDate).toJSDate();
      if (endJs < fromDate || ev.startDate.toJSDate() > toDate) continue;
      toItem(ev, ev.startDate, ev.endDate, uid);
    }
  }
  return out;
}

/** Grava os eventos de uma agenda externa (janela: 60 dias para trás, 365 para frente). */
export function applyFeed(feed, text) {
  const fromDate = new Date(Date.now() - 60 * 86400000);
  const toDate = new Date(Date.now() + 365 * 86400000);
  const items = occurrences(text, fromDate, toDate);
  const nowLocal = toLocal(new Date());
  const find = db.prepare('SELECT id FROM events WHERE feed_id = ? AND external_uid = ?');
  const ins = db.prepare(`INSERT INTO events (business, title, type, start_at, end_at, status, notes, feed_id, external_uid) VALUES (?, ?, 'externo', ?, ?, ?, ?, ?, ?)`);
  const upd = db.prepare(`UPDATE events SET business = ?, title = ?, start_at = ?, end_at = ?, status = ?, notes = ?, updated_at = datetime('now') WHERE id = ?`);
  const seen = new Set();
  let created = 0;
  let updated = 0;
  db.transaction(() => {
    for (const it of items) {
      seen.add(it.uid);
      const notes = [it.allDay ? 'Dia inteiro.' : '', it.location && `Local: ${it.location}`, it.description, `[${feed.name}]`].filter(Boolean).join('\n').slice(0, 19000);
      const status = (it.end_at || it.start_at) < nowLocal ? 'concluido' : 'pendente';
      const row = find.get(feed.id, it.uid);
      if (row) { upd.run(feed.business, it.title.slice(0, 290), it.start_at, it.end_at, status, notes, row.id); updated++; }
      else { ins.run(feed.business, it.title.slice(0, 290), it.start_at, it.end_at, status, notes, feed.id, it.uid); created++; }
    }
    // Remove o que foi apagado no Google (dentro da janela sincronizada).
    const fromLocal_ = toLocal(fromDate);
    const old = db.prepare('SELECT id, external_uid FROM events WHERE feed_id = ? AND start_at >= ?').all(feed.id, fromLocal_);
    const del = db.prepare('DELETE FROM events WHERE id = ?');
    for (const o of old) if (!seen.has(o.external_uid)) del.run(o.id);
    db.prepare(`UPDATE calendar_feeds SET last_sync_at = datetime('now'), last_error = NULL WHERE id = ?`).run(feed.id);
  })();
  return { total: items.length, created, updated };
}

export async function syncFeed(feed) {
  try {
    // Segue redirecionamentos só para os provedores de agenda permitidos.
    let url = feed.url;
    let res;
    for (let i = 0; i < 4; i++) {
      res = await fetch(url, { signal: AbortSignal.timeout(20000), headers: { Accept: 'text/calendar' }, redirect: 'manual' });
      if (res.status < 300 || res.status >= 400) break;
      url = normalizeFeedUrl(new URL(res.headers.get('location') || '', url).toString());
    }
    if (!res.ok) throw new Error(res.status === 404 ? 'Agenda não encontrada (o endereço secreto pode ter sido redefinido no Google).' : `A agenda respondeu com erro ${res.status}.`);
    const len = Number(res.headers.get('content-length') || 0);
    if (len > 15 * 1024 * 1024) throw new Error('A agenda é grande demais para importar.');
    const text = await res.text();
    return applyFeed(feed, text);
  } catch (e) {
    const msg = e.name === 'TimeoutError' ? 'A agenda demorou demais para responder.' : e.message || 'Falha ao ler a agenda.';
    db.prepare(`UPDATE calendar_feeds SET last_sync_at = datetime('now'), last_error = ? WHERE id = ?`).run(msg, feed.id);
    throw new HttpError(502, msg);
  }
}

export async function syncAll() {
  for (const f of db.prepare('SELECT * FROM calendar_feeds').all()) {
    await syncFeed(f).catch(() => {});
  }
}

export function removeFeed(id, user) {
  const f = db.prepare('SELECT * FROM calendar_feeds WHERE id = ?').get(id);
  if (!f) throw new HttpError(404, 'Agenda não encontrada.');
  db.transaction(() => {
    db.prepare('DELETE FROM events WHERE feed_id = ?').run(id);
    db.prepare('DELETE FROM calendar_feeds WHERE id = ?').run(id);
  })();
  audit({ user, entity: 'calendar', entityId: id, action: 'delete', summary: `Agenda externa "${f.name}" desconectada` });
}
