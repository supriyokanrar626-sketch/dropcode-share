'use strict';

const express = require('express');
const { loadConfig } = require('./config');
const { PUBLIC_DIR } = require('./constants');
const { HttpError } = require('./lib/errors');
const { createSupabaseStore } = require('./storage/supabase');
const { createShareService } = require('./services/shares');
const { createApiRouter } = require('./routes');

function createApp({ config = loadConfig(), store = null } = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Vercel and other reverse proxies set X-Forwarded-For; trust one hop so req.ip
  // (used for rate limiting) is the visitor's IP rather than the proxy's.
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  if (!config.configured) {
    app.use('/api', (req, res) => {
      res.status(503).json({
        error: `${config.configError || 'DropCode is not configured.'}`
      });
    });
  } else {
    const actualStore = store || createSupabaseStore(config);
    const service = createShareService({ store: actualStore, config });
    app.use('/api', createApiRouter({ service, config }));
  }

  // Local development serves the frontend from here. On Vercel, files in
  // public/ are served by the CDN before requests reach this function.
  app.use(express.static(PUBLIC_DIR));

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);

    if (err instanceof HttpError) {
      return res.status(err.status).json({ error: err.message });
    }

    if (err.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Request body is too large.' });
    }

    if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      return res.status(400).json({ error: 'Invalid JSON body.' });
    }

    if (err.status >= 400 && err.status < 500 && err.expose) {
      return res.status(err.status).json({ error: 'Invalid request body.' });
    }

    console.error(err);
    return res.status(500).json({ error: 'Something went wrong on the server.' });
  });

  return app;
}

const config = loadConfig();
const app = createApp({ config });

module.exports = app;
module.exports.createApp = createApp;

// Vercel imports this file as a serverless function (no listener is started).
// Running `npm start` locally starts a normal HTTP server with periodic cleanup.
if (require.main === module) {
  app.listen(config.port, () => {
    console.log(`DropCode is running at http://localhost:${config.port}`);
    if (!config.configured) {
      console.warn(`Warning: ${config.configError}`);
      console.warn('Copy .env.example to .env and fill in your Supabase credentials.');
    }
  });

  if (config.configured) {
    const store = createSupabaseStore(config);
    const service = createShareService({ store, config });
    const timer = setInterval(() => {
      service.cleanup({ limit: 100, batches: 1 }).catch((err) => {
        console.error('Periodic cleanup failed:', err.message);
      });
    }, 60 * 1000);
    timer.unref();
  }
}
