'use strict';

const express = require('express');
const { createLazyCleanup } = require('../middleware/cleanup');
const { createSystemRouter } = require('./system');
const { createDownloadRouter } = require('./download');
const { createShareRouter } = require('./shares');

function createApiRouter({ service, config }) {
  const router = express.Router();

  router.use(createLazyCleanup(service));
  router.use(createSystemRouter({ service, config }));
  router.use(createDownloadRouter({ service }));
  router.use(createShareRouter({ service }));

  router.use((req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  return router;
}

module.exports = { createApiRouter };
