'use strict';

const crypto = require('crypto');

function sha256(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex');
}

// Compares two values in constant time by comparing their SHA-256 digests.
function safeEqualText(a, b) {
  return safeEqualHex(sha256(a), sha256(b));
}

// Constant-time comparison for fixed-format hex digests.
function safeEqualHex(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { passwordSalt: salt, passwordHash: hash };
}

function verifyPassword(password, share) {
  if (typeof password !== 'string' || !share) return false;
  if (typeof share.passwordHash !== 'string' || typeof share.passwordSalt !== 'string') return false;
  try {
    const expected = Buffer.from(share.passwordHash, 'hex');
    if (expected.length === 0) return false;
    const actual = crypto.scryptSync(password, share.passwordSalt, expected.length);
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  } catch (err) {
    return false;
  }
}

module.exports = {
  sha256,
  safeEqualText,
  safeEqualHex,
  randomToken,
  hashPassword,
  verifyPassword
};
