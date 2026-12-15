// Link para o aluno preencher um protocolo (ex.: anamnese) sozinho, sem login.
// O link é pessoal, vale 30 dias e só pode ser enviado uma vez; a resposta entra na ficha do aluno.
import crypto from 'node:crypto';
import express from 'express';
import { audit, db, getSettings } from '../db.js';
import * as msg from '../messaging.js';
import { create, HttpError } from '../crud.js';
import { requireModule } from '../auth.js';
import { PROTOCOLS } from '../../shared/protocols.js';
import { notify } from '../notifications.js';

let ready = false;
function ensureTable() {
  if (ready) return;
  ready = true;
  db.exec(`
  CREATE TABLE IF NOT EXISTS student_form_links (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    protocol_id INTEGER,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE INDEX IF NOT EXISTS idx_form_links_student ON student_form_links(student_id);
`);
}

export const STUDENT_FORMS = ['anamnese', 'checkin']; // protocolos que o próprio aluno pode preencher
// O link do check-in é fixo: o aluno usa o mesmo link toda semana (vale 1 ano); a anamnese é de uso único (30 dias).
const REUSABLE = { checkin: true };
const DAYS = { anamnese: 30, checkin: 365 };
const MODULE_OF = { anamnese: 'avaliacoes', checkin: 'consultoria' };
const hash = (t) => crypto.createHash('sha256').update(String(t)).digest('hex');

function linkByToken(token) {
  ensureTable();
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(String(token || ''))) return null;
  const l = db.prepare('SELECT * FROM student_form_links WHERE token_hash = ?').get(hash(token));
  if (!l) return null;
  const student = db.prepare('SELECT id, full_name, email, birth_date FROM students WHERE id = ?').get(l.student_id);
  return student ? { ...l, student } : null;
}
const isExpired = (l) => l.expires_at < new Date().toISOString();

function recordConsent(l, req, actor) {
  const st = getSettings();
  const version = st.privacy_policy_version || '1';
  const today = new Date().toISOString().slice(0, 10);
  const evidence = `Aceite no link ${l.kind === 'checkin' ? 'de check-in' : 'da anamnese'} em ${new Date().toISOString()} · IP ${String(req.ip || '').replace(/^::ffff:/, '')} · ${String(req.get('user-agent') || '').slice(0, 160)}`;
  // Um registro por finalidade, só se ainda não houver consentimento ativo dessa finalidade para o aluno.
  for (const purpose of ['dados_saude', 'prestacao_servico']) {
    const has = db.prepare("SELECT 1 FROM privacy_consents WHERE student_id = ? AND purpose = ? AND granted = 1 AND revoked_at IS NULL AND policy_version = ?").get(l.student_id, purpose, version);
    if (has) continue;
    create('privacy_consents', { subject_type: 'aluno', subject_name: l.student.full_name, student_id: l.student_id, purpose, legal_basis: purpose === 'dados_saude' ? 'consentimento' : 'contrato', granted: true, date: today, method: 'link_aluno', policy_version: version, evidence }, actor);
  }
}

// ---------- Equipe (logada): gerar o link ----------
export const formAdminRoutes = express.Router();
formAdminRoutes.post('/', (req, res, next) => {
  const kind = String(req.body?.kind || 'anamnese');
  if (!STUDENT_FORMS.includes(kind)) return next(new HttpError(400, 'Esse protocolo não pode ser preenchido pelo aluno.'));
  return requireModule(MODULE_OF[kind], 'cadastrar')(req, res, next);
}, (req, res) => {
  const studentId = Number(req.body?.student_id);
  const kind = String(req.body?.kind || 'anamnese');
  if (!db.prepare('SELECT id FROM students WHERE id = ?').get(studentId)) throw new HttpError(404, 'Aluno não encontrado.');
  res.status(201).json(createFormLink(studentId, kind));
});

// Envio do link de check-in (semanal ou mensal) para vários alunos, por e-mail.
// Com o e-mail conectado, o sistema envia; sem ele, devolve os links prontos para mandar à mão.
formAdminRoutes.post('/checkin-envio', requireModule('consultoria', 'cadastrar'), async (req, res) => {
  const b = req.body || {};
  const ids = [...new Set((Array.isArray(b.student_ids) ? b.student_ids : []).map(Number).filter((n) => Number.isInteger(n) && n > 0))];
  const freq = b.frequency === 'mensal' ? 'mensal' : 'semanal';
  if (!ids.length) throw new HttpError(400, 'Escolha pelo menos um aluno.');
  if (ids.length > 300) throw new HttpError(400, 'No máximo 300 alunos por envio.');
  const site = (getSettings().public_url || process.env.PUBLIC_URL || 'https://treinadoragika.com').replace(/\/+$/, '');
  const rows = db.prepare(`SELECT id, full_name, email, phone FROM students WHERE id IN (${ids.map(() => '?').join(',')}) ORDER BY full_name`).all(...ids);
  const emailOn = !!msg.status().email?.connected && b.send !== false;
  const out = { sent: 0, failed: [], links: [], email_connected: !!msg.status().email?.connected };
  for (const s of rows) {
    const first = String(s.full_name || '').split(' ')[0];
    const url = `${site}${createFormLink(s.id, 'checkin').path}`;
    const subject = freq === 'mensal' ? 'Check-in do mês — Gika Treinadora' : 'Check-in da semana — Gika Treinadora';
    const text = `Olá, ${first}! Tudo bem?\n\nChegou a hora do seu check-in ${freq === 'mensal' ? 'do mês' : 'da semana'}. Leva poucos minutos e me ajuda a ajustar o seu treino:\n\n${url}\n\nQualquer dúvida, é só responder.\nGika Treinadora`;
    const item = { id: s.id, name: s.full_name, email: s.email || '', phone: s.phone || '', url, subject, text, sent: false };
    if (emailOn && s.email) {
      try {
        await msg.sendEmail({ to: s.email, subject, text, user: req.user, student_id: s.id, name: s.full_name });
        item.sent = true;
        out.sent++;
      } catch (e) {
        item.error = e.message;
        out.failed.push({ name: s.full_name, error: e.message });
      }
    }
    out.links.push(item);
  }
  audit({ user: req.user, entity: 'student_form_links', action: 'checkin_envio', summary: `Check-in ${freq} para ${rows.length} aluno(s): ${out.sent} e-mail(s) enviado(s)` });
  res.json(out);
});

/** Gera o link pessoal do aluno. Um link aberto por aluno e protocolo: o novo substitui o anterior. */
export function createFormLink(studentId, kind) {
  ensureTable();
  db.prepare('DELETE FROM student_form_links WHERE student_id = ? AND kind = ? AND used_at IS NULL').run(studentId, kind);
  if (REUSABLE[kind]) db.prepare('DELETE FROM student_form_links WHERE student_id = ? AND kind = ?').run(studentId, kind);
  const token = crypto.randomBytes(24).toString('base64url');
  const expires = new Date(Date.now() + DAYS[kind] * 864e5).toISOString();
  db.prepare('INSERT INTO student_form_links (student_id, kind, token_hash, expires_at) VALUES (?, ?, ?, ?)').run(studentId, kind, hash(token), expires);
  return { path: `/ficha/${token}`, expires_at: expires };
}

/** O aluno respondeu o check-in pelo link: avisa a gestão e marca o pedido do mês como respondido. */
function onCheckinAnswered(studentId, name, checkinId) {
  try {
    const first = String(name || '').split(' ')[0];
    notify({ kind: 'checkin', title: `✅ ${first || 'Aluno'} respondeu o check-in`, body: `${name} enviou o check-in. Ele está em Consultoria Online aguardando a sua análise.`, link: '/consultoria', dedupe: `checkin:${checkinId}` });
    const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'automation_items'").get();
    if (has) db.prepare(`UPDATE automation_items SET status = 'respondido', answered_at = datetime('now'), text = NULL WHERE automation = 'checkin_mensal' AND student_id = ? AND answered_at IS NULL`).run(studentId);
  } catch (e) {
    console.error('Aviso de check-in', e);
  }
}

// ---------- Público (aluno, sem login) ----------
export const formPublicRoutes = express.Router();
const tries = new Map();
formPublicRoutes.use((req, res, next) => {
  // limite simples contra abuso: 60 pedidos por 10 minutos por IP
  const now = Date.now();
  const t = (tries.get(req.ip) || []).filter((x) => now - x < 600000);
  t.push(now);
  tries.set(req.ip, t);
  if (t.length > 60) return res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos.' });
  next();
});

formPublicRoutes.get('/:token', (req, res) => {
  const l = linkByToken(req.params.token);
  if (!l) throw new HttpError(404, 'Link inválido. Peça um novo link para a sua treinadora.');
  if (l.used_at && !REUSABLE[l.kind]) return res.json({ done: true, business: getSettings().business_name });
  if (isExpired(l)) throw new HttpError(410, 'Este link expirou. Peça um novo link para a sua treinadora.');
  const def = PROTOCOLS[l.kind];
  res.json({
    kind: l.kind,
    business: getSettings().business_name,
    first_name: String(l.student.full_name || '').split(' ')[0],
    prefill: l.kind === 'checkin' ? {} : { nome: l.student.full_name || '', email: l.student.email || '', nascimento: l.student.birth_date ? l.student.birth_date.split('-').reverse().join('/') : '' },
    title: def.title,
    training: l.kind === 'checkin' ? trainingInfo(l.student_id) : null,
    last_sent: l.used_at || null,
  });
});

// Treino atual do aluno, para mostrar no topo do check-in.
function trainingInfo(studentId) {
  const c = db.prepare("SELECT current_plan_id, checkin_frequency_days FROM consulting WHERE student_id = ? AND status = 'ativo' ORDER BY id DESC").get(studentId);
  const plan = c?.current_plan_id
    ? db.prepare('SELECT name, phase, objective, review_date FROM training_plans WHERE id = ?').get(c.current_plan_id)
    : db.prepare("SELECT name, phase, objective, review_date FROM training_plans WHERE student_id = ? AND status != 'arquivado' ORDER BY COALESCE(start_date, '') DESC, id DESC").get(studentId);
  return { plan: plan || null, every: c?.checkin_frequency_days || 7 };
}

formPublicRoutes.post('/:token', (req, res) => {
  const l = linkByToken(req.params.token);
  if (!l) throw new HttpError(404, 'Link inválido. Peça um novo link para a sua treinadora.');
  if (l.used_at && !REUSABLE[l.kind]) throw new HttpError(409, 'Esta ficha já foi enviada. Obrigado!');
  if (REUSABLE[l.kind] && l.used_at && Date.now() - new Date(l.used_at.replace(' ', 'T') + 'Z').getTime() < 6 * 3600e3) throw new HttpError(409, 'Você já enviou o check-in agora há pouco. Obrigada!');
  if (isExpired(l)) throw new HttpError(410, 'Este link expirou. Peça um novo link para a sua treinadora.');
  // Campo invisível para pessoas: se vier preenchido, é robô. Responde como sucesso e não grava nada.
  if (req.body?.website) return res.status(201).json({ ok: true });
  const def = PROTOCOLS[l.kind];
  // LGPD (art. 11, I): dados de saúde só com consentimento específico e destacado, registrado com data, IP e versão da política.
  if (req.body?.consent !== true) throw new HttpError(400, 'Para enviar, marque que você concorda com o uso dos seus dados de saúde para o acompanhamento do treino.');
  const input = req.body?.answers && typeof req.body.answers === 'object' ? req.body.answers : {};
  // só aceita as perguntas do protocolo, como texto curto
  const answers = {};
  for (const sec of def.sections) {
    for (const it of sec.items) {
      for (const key of [it.id, `${it.id}_obs`]) {
        let v = input[key];
        if (v == null || v === '') continue;
        if (Array.isArray(v)) v = v.map((x) => String(x).slice(0, 200)).slice(0, 20);
        else v = String(v).slice(0, 5000);
        answers[key] = v;
      }
    }
  }
  if (!Object.keys(answers).length) throw new HttpError(400, 'Responda pelo menos uma pergunta antes de enviar.');
  const actor = { id: null, name: `${l.student.full_name} (link do aluno)` };
  recordConsent(l, req, actor);
  if (l.kind === 'checkin') {
    const num = (v) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) && String(v ?? '').trim() !== '' ? n : null; };
    const label = (id) => def.sections.flatMap((x) => x.items).find((it) => it.id === id)?.label || id;
    const extra = ['cargas', 'treino_dificil', 'aerobico', 'dor', 'sono', 'alimentacao', 'energia', 'peso']
      .filter((k) => answers[k])
      .map((k) => `${label(k)} ${answers[k]}${answers[`${k}_obs`] ? ` (${answers[`${k}_obs`]})` : ''}`);
    const feedback = [answers.feedback, extra.length ? extra.map((x) => `• ${x}`).join('\n') : ''].filter(Boolean).join('\n\n');
    const effort = num(answers.effort);
    const row = db.transaction(() => {
      const c = create('checkins', {
        student_id: l.student_id,
        date: new Date().toISOString().slice(0, 10),
        sessions_done: num(answers.sessions_done),
        sessions_planned: num(answers.sessions_planned),
        effort: effort != null ? Math.max(0, Math.min(10, effort)) : null,
        feedback: feedback.slice(0, 5000) || null,
        difficulties: answers.difficulties || null,
        status: 'pendente',
      }, actor);
      db.prepare("UPDATE student_form_links SET used_at = datetime('now') WHERE id = ?").run(l.id);
      return c;
    })();
    onCheckinAnswered(l.student_id, l.student.full_name, row.id);
    return res.status(201).json({ ok: true, id: row.id });
  }
  const row = db.transaction(() => {
    const p = create('protocols', { student_id: l.student_id, kind: l.kind, date: new Date().toISOString().slice(0, 10), answers, notes: 'Preenchido pelo aluno pelo link.' }, actor);
    db.prepare("UPDATE student_form_links SET used_at = datetime('now'), protocol_id = ? WHERE id = ?").run(p.id, l.id);
    return p;
  })();
  try {
    const first = String(l.student.full_name || '').split(' ')[0];
    const label = l.kind === 'anamnese' ? 'a anamnese' : 'a ficha';
    notify({ kind: 'ficha', title: `📋 ${first || 'Aluno'} respondeu ${label}`, body: `${l.student.full_name} preencheu ${label} pelo link. Ela está na ficha do aluno, em Anamnese e avaliações.`, link: `/alunos/${l.student_id}?tab=avaliacoes`, dedupe: `protocolo:${row.id}` });
  } catch (e) {
    console.error('Aviso de ficha', e);
  }
  res.status(201).json({ ok: true, id: row.id });
});
