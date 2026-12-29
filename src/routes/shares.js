'use strict';

const express = require('express');
const { asyncHandler } = require('../lib/errors');
const { createOpenRateLimiter } = require('../middleware/rateLimit');

function createShareRouter({ service }) {
  const router = express.Router();
  const openRateLimiter = createOpenRateLimiter(service);

  router.post('/share/text', asyncHandler(async (req, res) => {
    const result = await service.createTextShare(req.body || {});
    res.status(201).json(result);
  }));

  // File shares are uploaded in three steps:
  // 1. POST /api/share/file/init     -> { code, creatorToken, uploadUrl }
  // 2. PUT  <uploadUrl>              -> browser uploads the file to Supabase Storage
  // 3. POST /api/share/file/complete -> marks the share as ready
  router.post('/share/file/init', asyncHandler(async (req, res) => {
    const result = await service.initFileUpload(req.body || {});
    res.status(201).json(result);
  }));

  router.post('/share/file/complete', asyncHandler(async (req, res) => {
    const result = await service.completeFileUpload({
      code: req.body && req.body.code,
      creatorToken: req.get('x-creator-token') || ''
    });
    res.json(result);
  }));

  router.get('/share/:code', openRateLimiter, asyncHandler(async (req, res) => {
    const share = await service.findOpenableShare(req.params.code);
    if (share.passwordHash) {
      return res.json({ passwordRequired: true, type: share.type });
    }
    return res.json(await service.consumeOpen(share));
  }));

  router.post('/share/:code/unlock', openRateLimiter, asyncHandler(async (req, res) => {
    const password = req.body && req.body.password;
    return res.json(await service.unlockShare(req.params.code, password));
  }));

  router.delete('/share/:code', asyncHandler(async (req, res) => {
    await service.deleteShare(req.params.code, req.get('x-creator-token') || '');
    res.json({ ok: true });
  }));

  return router;
}

module.exports = { createShareRouter };
