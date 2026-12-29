const express = require('express');
const { HttpError } = require('../../shared/httpError');
const { sha256, safeEqualHex } = require('../../shared/crypto');
const { deleteShare, getLiveShare } = require('../../shared/share');
const { rateLimit } = require('../../shared/rateLimit');

const router = express.Router();

router.delete('/:code', rateLimit('delete'), (req, res, next) => {
  try {
    const share = getLiveShare(req.params.code);
    const creatorToken = req.get('x-creator-token');
    if (typeof creatorToken !== 'string' || !creatorToken || !safeEqualHex(sha256(creatorToken), share.creatorTokenHash)) {
      throw new HttpError(404, 'No share found for that code.');
    }

    deleteShare(share.code);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
