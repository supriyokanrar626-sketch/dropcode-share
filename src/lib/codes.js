'use strict';

const crypto = require('crypto');
const { CODE_ALPHABET, CODE_PATTERN } = require('../constants');

function normalizeCode(raw) {
  return String(raw == null ? '' : raw).trim().toUpperCase();
}

// Rejection sampling keeps every character uniformly distributed.
// 256 is divisible by 32, so bytes >= 224 are rejected.
function generateCode() {
  const limit = 256 - (256 % CODE_ALPHABET.length);
  let code = '';
  while (code.length < 4) {
    const bytes = crypto.randomBytes(8);
    for (const byte of bytes) {
      if (byte < limit) {
        code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
        if (code.length === 4) break;
      }
    }
  }
  return code;
}

function isCodeFormat(value) {
  return CODE_PATTERN.test(value);
}

module.exports = { normalizeCode, generateCode, isCodeFormat };
