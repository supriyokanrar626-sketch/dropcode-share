const crypto = require('crypto');
const { ACCESS_TOKEN_TTL_MS } = require('../../config');
const { saveData } = require('../../shared/dataStore');
const { sha256 } = require('../../shared/crypto');
const { deleteShare, hasReachedViewLimit } = require('../../shared/share');
const { pruneAccessTokens } = require('../../shared/accessTokens');

function publicSharePayload(share, accessToken) {
  return {
    code: share.code,
    type: share.type,
    text: share.type === 'text' ? share.text : null,
    file: share.type === 'file'
      ? { name: share.originalName, size: share.size, mime: share.mime }
      : null,
    accessToken: accessToken || null,
    viewCount: share.viewCount,
    maxViews: share.maxViews,
    expiresAt: share.expiresAt
  };
}

// Counts one view, issues a download token for files and removes text shares that hit their limit.
function completeOpen(share) {
  const now = Date.now();
  let accessToken = null;

  if (share.type === 'file') {
    pruneAccessTokens(share, now);
    accessToken = crypto.randomBytes(32).toString('hex');
    share.accessTokens.push({
      tokenHash: sha256(accessToken),
      expiresAt: new Date(now + ACCESS_TOKEN_TTL_MS).toISOString()
    });
  }

  share.viewCount += 1;
  const reachedLimit = hasReachedViewLimit(share);

  if (share.type === 'file' && reachedLimit) share.blocked = true;

  const payload = publicSharePayload(share, accessToken);

  if (share.type === 'text' && reachedLimit) {
    deleteShare(share.code);
  } else {
    saveData();
  }

  return payload;
}

module.exports = { completeOpen };
