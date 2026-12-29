'use strict';

const { CLEANUP_LAZY_INTERVAL_MS, CLEANUP_LAZY_BATCH } = require('../constants');

// Serverless functions cannot rely on setInterval. Each warm instance instead
// cleans up a small batch of expired shares at most once per minute, before
// handling an API request. The daily cron endpoint is a second safety net.
function createLazyCleanup(service) {
  let lastRunAt = 0;
  let running = false;

  return function lazyCleanup(req, res, next) {
    if (req.path === '/cron/cleanup') return next();

    const currentMs = Date.now();
    if (running || currentMs - lastRunAt < CLEANUP_LAZY_INTERVAL_MS) return next();

    lastRunAt = currentMs;
    running = true;
    service.cleanup({ limit: CLEANUP_LAZY_BATCH, batches: 1 })
      .catch((err) => console.error('Opportunistic cleanup failed:', err.message))
      .finally(() => {
        running = false;
        next();
      });
  };
}

module.exports = { createLazyCleanup };
