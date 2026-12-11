// Limite de requisições em memória (janela fixa), por IP ou por usuário.
// Protege formulários públicos, login, webhook e rotas caras (IA, upload) contra robôs e abuso.
const buckets = new Map();

// Limpa janelas vencidas de tempos em tempos para não crescer sem limite.
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k);
}, 60_000).unref();

/**
 * @param {object} o
 * @param {string} o.name   nome do limite (separa contadores)
 * @param {number} o.max    requisições permitidas na janela
 * @param {number} o.windowMs tamanho da janela
 * @param {(req)=>string} [o.key] chave (padrão: IP; com usuário logado, o id dele)
 * @param {string} [o.message]
 * @param {(req)=>boolean} [o.skip]
 */
export function rateLimit({ name, max, windowMs, key, message, skip }) {
  return (req, res, next) => {
    if (process.env.RATE_LIMIT === 'off' || skip?.(req)) return next();
    const id = key ? key(req) : req.user?.id ? `u${req.user.id}` : req.ip;
    const k = `${name}|${id}`;
    const now = Date.now();
    let b = buckets.get(k);
    if (!b || b.reset <= now) {
      b = { count: 0, reset: now + windowMs };
      buckets.set(k, b);
    }
    b.count += 1;
    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(Math.max(0, max - b.count)));
    if (b.count > max) {
      res.setHeader('Retry-After', String(Math.ceil((b.reset - now) / 1000)));
      return res.status(429).json({ error: message || 'Muitas requisições em pouco tempo. Aguarde um instante e tente de novo.' });
    }
    next();
  };
}

export const _resetRateLimits = () => buckets.clear();
