const express = require('express');
const { HttpError } = require('../../shared/httpError');
const { verifyPassword } = require('../../shared/crypto');
const { isBlocked, getLiveShare } = require('../../shared/share');
const { rateLimit } = require('../../shared/rateLimit');
const { completeOpen } = require('./open.service');

const router = express.Router();

router.get('/:code', rateLimit('open'), (req, res, next) => {
  try {
    const share = getLiveShare(req.params.code);
    if (isBlocked(share)) throw new HttpError(404, 'This share has expired or reached its view limit.');

    if (share.passwordHash) {
      return res.json({ passwordRequired: true, type: share.type });
    }
    return res.json(completeOpen(share));
  } catch (err) {
    return next(err);
  }
});

router.post('/:code/unlock', rateLimit('open'), (req, res, next) => {
  try {
    const share = getLiveShare(req.params.code);
    if (isBlocked(share)) throw new HttpError(404, 'This share has expired or reached its view limit.');
    if (!share.passwordHash) throw new HttpError(400, 'This share does not need a password.');

    const password = req.body && req.body.password;
    if (typeof password !== 'string' || password.length === 0) {
      throw new HttpError(400, 'Password is required.');
    }
    if (!verifyPassword(password, share)) {
      throw new HttpError(401, 'Incorrect password.');
    }

    return res.json(completeOpen(share));
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
