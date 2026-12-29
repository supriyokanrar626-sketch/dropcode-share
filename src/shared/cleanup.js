const { db, saveData } = require('./dataStore');
const { removeStoredFile } = require('./fileStore');
const { isExpired, isBlocked } = require('./share');
const { pruneAccessTokens } = require('./accessTokens');
const { attempts } = require('./rateLimit');

function cleanupExpiredShares() {
  const now = Date.now();
  let changed = false;

  for (const [code, share] of Object.entries(db.shares)) {
    if (isExpired(share, now)) {
      delete db.shares[code];
      if (share.type === 'file') removeStoredFile(share.storedName);
      changed = true;
      continue;
    }

    if (share.type === 'file' && isBlocked(share)) {
      const before = Array.isArray(share.accessTokens) ? share.accessTokens.length : 0;
      pruneAccessTokens(share, now);
      if (share.accessTokens.length !== before) changed = true;

      if (share.accessTokens.length === 0) {
        delete db.shares[code];
        removeStoredFile(share.storedName);
        changed = true;
      }
    }
  }

  for (const [ip, entry] of attempts) {
    if (entry.resetAt <= now) attempts.delete(ip);
  }

  if (changed) saveData();
}

module.exports = { cleanupExpiredShares };
