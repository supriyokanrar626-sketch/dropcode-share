const { RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_MS } = require('../config');

const attempts = new Map();

function rateLimit(group) {
  return (req, res, next) => {
    const ip = group + ':' + (req.ip || req.socket.remoteAddress || 'unknown');
    const now = Date.now();
    let entry = attempts.get(ip);

    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
      attempts.set(ip, entry);
    }

    entry.count += 1;
    if (entry.count > RATE_LIMIT_MAX) {
      res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
      return res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
    }

    return next();
  };
}

module.exports = { attempts, rateLimit };
