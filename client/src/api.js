// Cliente HTTP: trata erros de forma padronizada e redireciona ao login quando a sessão expira.
export class ApiError extends Error {
  constructor(status, message, fields) {
    super(message);
    this.status = status;
    this.fields = fields || {};
  }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => (onUnauthorized = fn);

export async function api(path, { method = 'GET', body, form } = {}) {
  const headers = { 'X-Requested-With': 'gika' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch('/api' + path, { method, headers, body: form || (body !== undefined ? JSON.stringify(body) : undefined), credentials: 'same-origin' });
  } catch {
    throw new ApiError(0, 'Não foi possível conectar ao servidor. Verifique sua conexão.');
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/')) onUnauthorized(data.error);
    throw new ApiError(res.status, data.error || 'Erro inesperado.', data.fields);
  }
  return data;
}

export const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o || {})) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? '?' + s : '';
};

export const data = {
  list: (entity, params) => api(`/data/${entity}${qs(params)}`),
  get: (entity, id) => api(`/data/${entity}/${id}`),
  create: (entity, body) => api(`/data/${entity}`, { method: 'POST', body }),
  update: (entity, id, body) => api(`/data/${entity}/${id}`, { method: 'PUT', body }),
  remove: (entity, id) => api(`/data/${entity}/${id}`, { method: 'DELETE' }),
};

export const todayStr = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const addDays = (s, n) => {
  const d = new Date(s + 'T12:00:00');
  d.setDate(d.getDate() + n);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
export const br = (s) => (s ? String(s).slice(0, 10).split('-').reverse().join('/') : '—');
export const brDateTime = (s) => (s ? `${br(s)} ${String(s).slice(11, 16)}` : '—');
export const num = (v) => (v === null || v === undefined || v === '' ? '—' : Number(v).toLocaleString('pt-BR'));
