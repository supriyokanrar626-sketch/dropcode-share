const fs = require('fs');
const path = require('path');
const express = require('express');
const { UPLOAD_DIR, INLINE_IMAGE_TYPES } = require('../../config');
const { HttpError } = require('../../shared/httpError');
const { sha256, safeEqualHex } = require('../../shared/crypto');
const { deleteShare, hasReachedViewLimit, getLiveShare } = require('../../shared/share');
const { pruneAccessTokens } = require('../../shared/accessTokens');
const { rateLimit } = require('../../shared/rateLimit');

const router = express.Router();

router.get('/:code/download', rateLimit('download'), (req, res, next) => {
  try {
    const share = getLiveShare(req.params.code);
    if (share.type !== 'file' || !share.storedName) {
      throw new HttpError(404, 'No share found for that code.');
    }

    const now = Date.now();
    pruneAccessTokens(share, now);
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const tokenHash = token ? sha256(token) : '';
    const tokenValid = Boolean(tokenHash) && share.accessTokens.some((entry) => safeEqualHex(entry.tokenHash, tokenHash));
    if (!tokenValid) throw new HttpError(404, 'No share found for that code.');

    const filePath = path.join(UPLOAD_DIR, path.basename(share.storedName));
    if (!fs.existsSync(filePath)) {
      deleteShare(share.code);
      throw new HttpError(404, 'The shared file is no longer available.');
    }

    const wantsPreview = req.query.preview === '1';
    const inlineImage = wantsPreview && INLINE_IMAGE_TYPES.has(share.mime);
    const extension = path.extname(share.originalName).replace(/[^A-Za-z0-9.]/g, '');
    const fallbackName = `dropcode-${share.code}${extension}`;

    res.setHeader('Content-Type', inlineImage ? share.mime : 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${inlineImage ? 'inline' : 'attachment'}; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(share.originalName)}`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    return res.sendFile(filePath, (err) => {
      if (err) {
        if (!res.headersSent) next(new HttpError(404, 'The shared file is no longer available.'));
        return;
      }
      // A maxed-out file share is removed after a real download (previews do not remove it).
      if (!wantsPreview && hasReachedViewLimit(share)) {
        deleteShare(share.code);
      }
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
