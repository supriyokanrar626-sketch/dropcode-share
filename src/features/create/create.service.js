const crypto = require('crypto');
const { CODE_ALPHABET } = require('../../config');
const { db, saveData } = require('../../shared/dataStore');
const { sha256, hashPassword } = require('../../shared/crypto');

function generateCode() {
  let code = '';
  while (code.length < 4) {
    const bytes = crypto.randomBytes(8);
    for (const byte of bytes) {
      if (byte < 248) {
        code += CODE_ALPHABET[byte % CODE_ALPHABET.length];
        if (code.length === 4) break;
      }
    }
  }
  return code;
}

function generateUniqueCode() {
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const code = generateCode();
    if (!db.shares[code]) return code;
  }
  throw new Error('Could not generate a unique code');
}

function createShare(fields, options) {
  const now = Date.now();
  const creatorToken = crypto.randomBytes(32).toString('hex');
  const share = {
    code: generateUniqueCode(),
    type: fields.type,
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + options.expiryMinutes * 60 * 1000).toISOString(),
    expiryMinutes: options.expiryMinutes,
    maxViews: options.maxViews,
    burnAfterRead: options.burnAfterRead,
    viewCount: 0,
    blocked: false,
    creatorTokenHash: sha256(creatorToken),
    accessTokens: []
  };

  if (options.password) Object.assign(share, hashPassword(options.password));
  if (fields.type === 'text') {
    share.text = fields.text;
  } else {
    share.originalName = fields.originalName;
    share.storedName = fields.storedName;
    share.mime = fields.mime;
    share.size = fields.size;
  }

  db.shares[share.code] = share;
  try {
    saveData();
  } catch (err) {
    delete db.shares[share.code];
    throw err;
  }
  return { share, creatorToken };
}

module.exports = { createShare };
