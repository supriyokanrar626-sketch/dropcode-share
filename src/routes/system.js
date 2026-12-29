'use strict';

const express = require('express');
const { asyncHandler } = require('../lib/errors');
const { safeEqualText } = require('../lib/security');
const { CLEANUP_CRON_BATCH, CLEANUP_CRON_MAX_BATCHES } = require('../constants');

function createSystemRouter({ service, config }) {
  const router = express.Router();

  router.get('/health', (req, res) => {
    res.json({ ok: true });
  });

  // Called by Vercel Cron (daily on the Hobby plan). Vercel sends the value of
  // CRON_SECRET as an "Authorization: Bearer <secret>" header.
  router.get('/cron/cleanup', asyncHandler(async (req, res) => {
    const authorization = req.get('authorization') || '';
    const expected = config.cronSecret ? `Bearer ${config.cronSecret}` : '';
    if (!expected || !safeEqualText(authorization, expected)) {
      return res.status(401).json({ error: 'Unauthorized.' });
    }

    const result = await service.cleanup({
      limit: CLEANUP_CRON_BATCH,
      batches: CLEANUP_CRON_MAX_BATCHES
    });
    return res.json({ ok: true, ...result });
  }));

  return router;
}

module.exports = { createSystemRouter };
