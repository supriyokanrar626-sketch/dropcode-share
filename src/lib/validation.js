'use strict';

const {
  EXPIRY_OPTIONS,
  MAX_VIEWS_OPTIONS,
  BLOCKED_EXTENSIONS,
  MAX_FILE_SIZE,
  MAX_FILE_NAME_LENGTH,
  DEFAULT_EXPIRY_MINUTES,
  DEFAULT_MAX_VIEWS
} = require('../constants');
const { HttpError } = require('./errors');

function parseExpiryMinutes(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_EXPIRY_MINUTES;
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  if (!Number.isInteger(n) || !EXPIRY_OPTIONS.includes(n)) {
    throw new HttpError(400, 'expiryMinutes must be one of 10, 60, 1440 or 10080.');
  }
  return n;
}

function parseMaxViews(value) {
  if (value === undefined || value === null || value === '') return DEFAULT_MAX_VIEWS;
  const n = typeof value === 'string' ? Number(value.trim()) : value;
  if (!Number.isInteger(n) || !MAX_VIEWS_OPTIONS.includes(n)) {
    throw new HttpError(400, 'maxViews must be one of 0, 1 or 5.');
  }
  return n;
}

function parseBurnAfterRead(value) {
  return value === true || value === 'true' || value === 1 || value === '1';
}

function parseShareOptions(body = {}) {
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

// Keeps only the base name and removes control characters that are not safe in headers.
function cleanFileName(raw) {
  const text = String(raw == null ? '' : raw).replace(/\\/g, '/');
  const parts = text.split('/');
  const base = parts[parts.length - 1] || '';
  const cleaned = base.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return cleaned === '.' || cleaned === '..' ? '' : cleaned;
}

function isBlockedFileName(name) {
  const match = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
  return Boolean(match && BLOCKED_EXTENSIONS.has(match[1].toLowerCase()));
}

const MIME_PATTERN = /^[a-z0-9][a-z0-9!#$&^_.+-]{0,63}\/[a-z0-9][a-z0-9!#$&^_.+-]{0,127}$/;

// MIME types are echoed back in Content-Type headers, so only allow a strict type/subtype token.
function parseMime(raw) {
  const value = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return MIME_PATTERN.test(value) ? value : 'application/octet-stream';
}

function parseFileUploadRequest(body = {}) {
  const filename = cleanFileName(body.filename);
  if (!filename) throw new HttpError(400, 'File name is required.');
  if (filename.length > MAX_FILE_NAME_LENGTH) {
    throw new HttpError(400, `File name is too long. Maximum is ${MAX_FILE_NAME_LENGTH} characters.`);
  }
  if (isBlockedFileName(filename)) throw new HttpError(400, 'This file type is not allowed.');

  let size;
  if (typeof body.size === 'number') size = body.size;
  else if (typeof body.size === 'string' && body.size.trim() !== '') size = Number(body.size.trim());
  else size = NaN;

  if (!Number.isInteger(size) || size < 0) throw new HttpError(400, 'Invalid file size.');
  if (size > MAX_FILE_SIZE) throw new HttpError(413, 'File is too large. Maximum size is 50 MB.');

  const mime = parseMime(body.mime);
  const options = parseShareOptions(body);
  return { filename, size, mime, options };
}

module.exports = {
  parseExpiryMinutes,
  parseMaxViews,
  parseBurnAfterRead,
  parseShareOptions,
  cleanFileName,
  isBlockedFileName,
  parseMime,
  parseFileUploadRequest
};
