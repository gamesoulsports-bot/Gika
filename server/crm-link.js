// Ligação com o CRM Grupo G3 (treinadoragika.online): outro site, com banco próprio.
// O nosso servidor entra lá com um usuário do CRM (e-mail e senha guardados criptografados)
// e busca o resumo de cada empresa. Nada é gravado no CRM a partir daqui.
import { getSettings, setSetting } from './db.js';
import { encrypt, decrypt } from './vault.js';
import { HttpError } from './crud.js';

const BUSINESSES = ['gika', 'gfit', 'gamesoul'];
const DEFAULT_URL = 'https://treinadoragika.online';
let cookie = null; // sessão aberta no CRM (só na memória)
const cache = new Map(); // business -> { at, data }

export function linkConfig() {
  const s = getSettings();
  return { url: (s.crm_g3_url || DEFAULT_URL).replace(/\/+$/, ''), email: s.crm_g3_email || '', hasPassword: !!s.crm_g3_pass };
}

function cleanUrl(u) {
  let url;
  try { url = new URL(String(u || DEFAULT_URL).trim()); } catch { throw new HttpError(400, 'Endereço do CRM inválido.'); }
  const local = ['localhost', '127.0.0.1'].includes(url.hostname) && process.env.NODE_ENV !== 'production';
  if (url.protocol !== 'https:' && !local) throw new HttpError(400, 'O endereço do CRM precisa começar com https://');
  return url.origin;
}

async function login() {
  const s = getSettings();
  if (!s.crm_g3_email || !s.crm_g3_pass) throw new HttpError(409, 'O CRM Grupo G3 ainda não foi conectado.');
  const { url } = linkConfig();
  let r;
  try {
    r = await fetch(`${url}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'gika' },
      body: JSON.stringify({ email: s.crm_g3_email, password: decrypt(s.crm_g3_pass) }),
      signal: AbortSignal.timeout(15000),
    });
  } catch {
    throw new HttpError(502, 'Não consegui falar com o CRM Grupo G3 agora. Tente de novo em instantes.');
  }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new HttpError(502, `O CRM recusou o acesso: ${j.error || `erro ${r.status}`}`);
  }
  const set = r.headers.getSetCookie?.() || [r.headers.get('set-cookie') || ''];
  const c = set.map((x) => String(x).split(';')[0]).find((x) => x.startsWith('gika_session='));
  if (!c) throw new HttpError(502, 'O CRM não abriu a sessão.');
  cookie = c;
}

async function crmGet(path, retry = true) {
  if (!cookie) await login();
  const { url } = linkConfig();
  let r;
  try {
    r = await fetch(`${url}${path}`, { headers: { Cookie: cookie, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
  } catch {
    throw new HttpError(502, 'Não consegui falar com o CRM Grupo G3 agora. Tente de novo em instantes.');
  }
  if (r.status === 401 && retry) { cookie = null; return crmGet(path, false); }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    throw new HttpError(502, `O CRM respondeu com erro: ${j.error || r.status}`);
  }
  return r.json();
}

export async function saveLink({ url, email, password }) {
  const cur = getSettings();
  const e = String(email || '').trim().toLowerCase();
  if (!e || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new HttpError(400, 'Informe o e-mail do usuário do CRM.');
  if (!password && !cur.crm_g3_pass) throw new HttpError(400, 'Informe a senha do usuário do CRM.');
  const prev = { url: cur.crm_g3_url, email: cur.crm_g3_email, pass: cur.crm_g3_pass };
  setSetting('crm_g3_url', cleanUrl(url));
  setSetting('crm_g3_email', e);
  if (password) setSetting('crm_g3_pass', encrypt(String(password)));
  cookie = null; cache.clear();
  try {
    await login(); // testa na hora: só guarda se o CRM aceitar
  } catch (err) {
    setSetting('crm_g3_url', prev.url || DEFAULT_URL);
    setSetting('crm_g3_email', prev.email || '');
    setSetting('crm_g3_pass', prev.pass || '');
    throw err;
  }
  return linkConfig();
}

export function removeLink() {
  setSetting('crm_g3_email', ''); setSetting('crm_g3_pass', '');
  cookie = null; cache.clear();
  return linkConfig();
}

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

/** Resumo de UMA empresa no CRM: números do mês, funil, negócios em aberto e tarefas. */
export async function summary(business, { fresh = false } = {}) {
  if (!BUSINESSES.includes(business)) throw new HttpError(400, 'Empresa inválida.');
  const hit = cache.get(business);
  if (!fresh && hit && Date.now() - hit.at < 60_000) return hit.data;
  const q = `business=${encodeURIComponent(business)}`;
  const [dash, deals, tasks] = await Promise.all([
    crmGet(`/api/crm/dashboard?${q}`),
    crmGet(`/api/crm/deals?${q}&status=aberta`).catch(() => []),
    crmGet(`/api/crm/tasks?${q}`).catch(() => []),
  ]);
  const p = dash?.per?.[business] || {};
  const list = (x) => (Array.isArray(x) ? x : Array.isArray(x?.rows) ? x.rows : Array.isArray(x?.items) ? x.items : []);
  const data = {
    from: dash?.from, to: dash?.to, today: dash?.today,
    kpis: {
      leads_today: num(p.leads_today), new_contacts: num(p.new_contacts), in_progress: num(p.in_progress),
      awaiting_reply: num(p.awaiting_reply), proposals: num(p.proposals), sales: num(p.sales), revenue: num(p.revenue),
      conversion: p.conversion ?? null, followups_pending: num(p.followups_pending), lost: num(p.lost),
      open_deals: num(p.open_pipeline?.n), open_value: num(p.open_pipeline?.v),
    },
    funnel: (p.funnel || []).map((s) => ({ name: s.name, kind: s.kind, n: num(s.n), v: num(s.v) })),
    sources: (p.by_source || []).map((s) => ({ source: s.source, n: num(s.n) })),
    deals: list(deals).filter((d) => !d.business || d.business === business).slice(0, 8).map((d) => ({
      id: d.id, title: d.title || d.name || '', contact: d.contact_name || d.contact?.name || '', stage: d.stage_name || '', value: num(d.value), updated: d.updated_at || d.stage_changed_at || d.created_at || '',
    })),
    tasks: list(tasks).filter((t) => (!t.business || t.business === business) && t.status !== 'concluida').slice(0, 8).map((t) => ({
      id: t.id, title: t.title || '', contact: t.contact_name || '', due: t.due_at || '', late: t.state === 'atrasada', priority: t.priority || '',
    })),
    fetched_at: new Date().toISOString(),
  };
  cache.set(business, { at: Date.now(), data });
  return data;
}
