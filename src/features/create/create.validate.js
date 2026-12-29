const path = require('path');
const { EXPIRY_OPTIONS, MAX_VIEWS_OPTIONS, BLOCKED_EXTENSIONS } = require('../../config');
const { HttpError } = require('../../shared/httpError');

function parseExpiryMinutes(value) {
  if (value === undefined || value === null || value === '') return 60;
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  if (!Number.isInteger(n) || !EXPIRY_OPTIONS.includes(n)) {
    throw new HttpError(400, 'expiryMinutes must be one of 10, 60, 1440 or 10080.');
  }
  return n;
}

function parseMaxViews(value) {
  if (value === undefined || value === null || value === '') return 0;
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  if (!Number.isInteger(n) || !MAX_VIEWS_OPTIONS.includes(n)) {
    throw new HttpError(400, 'maxViews must be one of 0, 1 or 5.');
  }
  return n;
}

function parseBurnAfterRead(value) {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function parseShareOptions(body) {
  const expiryMinutes = parseExpiryMinutes(body.expiryMinutes);
  const burnAfterRead = parseBurnAfterRead(body.burnAfterRead);
  let maxViews = parseMaxViews(body.maxViews);
  if (burnAfterRead) maxViews = 1;

  let password = null;
  if (body.password !== undefined && body.password !== null && body.password !== '') {
    if (typeof body.password !== 'string') throw new HttpError(400, 'Password must be text.');
    if (body.password.length < 4) throw new HttpError(400, 'Password must be at least 4 characters.');
    password = body.password;
  }

  return { expiryMinutes, maxViews, burnAfterRead, password };
}

// Busboy reads filename as latin1; browsers send UTF-8 bytes (e.g. Bengali names).
function fixOriginalName(rawName) {
  const decoded = Buffer.from(String(rawName || ''), 'latin1').toString('utf8');
  const cleaned = path.posix.basename(decoded.replace(/\\/g, '/')).replace(/\0/g, '').trim();
  return cleaned || 'file';
}

function isBlockedFileName(name) {
  const ext = path.extname(name).toLowerCase().replace(/^\./, '');
  return BLOCKED_EXTENSIONS.has(ext);
}

module.exports = { fixOriginalName, isBlockedFileName, parseShareOptions };
