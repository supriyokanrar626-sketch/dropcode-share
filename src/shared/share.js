const { HttpError } = require('./httpError');
const { db, saveData } = require('./dataStore');
const { removeStoredFile } = require('./fileStore');

function deleteShare(code) {
  const share = db.shares[code];
  if (!share) return;
  delete db.shares[code];
  if (share.type === 'file') removeStoredFile(share.storedName);
  saveData();
}

function normalizeCode(raw) {
  return String(raw || '').trim().toUpperCase();
}

function isExpired(share, now = Date.now()) {
  return new Date(share.expiresAt).getTime() <= now;
}

function hasReachedViewLimit(share) {
  return share.maxViews > 0 && share.viewCount >= share.maxViews;
}

function isBlocked(share) {
  return share.type === 'file' && (share.blocked === true || hasReachedViewLimit(share));
}

function getLiveShare(rawCode) {
  const code = normalizeCode(rawCode);
  const share = db.shares[code];
  if (!share) throw new HttpError(404, 'No share found for that code.');
  if (isExpired(share)) {
    deleteShare(code);
    throw new HttpError(404, 'No share found for that code.');
  }
  return share;
}

module.exports = { isExpired, isBlocked, getLiveShare, deleteShare, hasReachedViewLimit };
