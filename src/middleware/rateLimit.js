'use strict';

const { asyncHandler } = require('../lib/errors');

// Rate limits share opens/unlocks per IP. Counters live in Postgres so they
// work across serverless instances (see consume_rate_limit in supabase/schema.sql).
function createOpenRateLimiter(service) {
  return asyncHandler(async (req, res, next) => {
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    const { allowed, retryAfter } = await service.checkOpenRateLimit(ip);
    if (!allowed) {
      res.setHeader('Retry-After', String(Math.max(1, retryAfter)));
      return res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
    }
    return next();
  });
}

module.exports = { createOpenRateLimiter };
