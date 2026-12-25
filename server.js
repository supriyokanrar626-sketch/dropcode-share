'use strict';

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const multer = require('multer');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');
const DATA_FILE = path.join(__dirname, 'data.json');
const UPLOAD_DIR = path.join(__dirname, 'uploads');

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const EXPIRY_OPTIONS = [10, 60, 1440, 10080];
const MAX_VIEWS_OPTIONS = [0, 1, 5];
const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'com', 'scr']);
const MAX_TEXT_LENGTH = 200000;
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const ACCESS_TOKEN_TTL_MS = 10 * 60 * 1000;
const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_MS = 60 * 1000;
const INLINE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/avif']);

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------------------------------------------------------------------------
// Storage: data.json (written atomically) and uploads/
// ---------------------------------------------------------------------------

let db = { shares: {} };

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Write to a temp file, then rename over data.json. On Windows an antivirus or
// indexer can briefly lock the target, so retry rename a few times.
function saveData() {
  const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
  const payload = JSON.stringify(db, null, 2);
  let lastError = null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      fs.writeFileSync(tmpFile, payload);
      fs.renameSync(tmpFile, DATA_FILE);
      return;
    } catch (err) {
      lastError = err;
      if (err.code !== 'EPERM' && err.code !== 'EACCES' && err.code !== 'EBUSY') break;
      sleepSync(25 * (attempt + 1));
    }
  }

  try {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  } catch (err) {
    // Ignore cleanup errors; data.json is still the previous valid file.
  }
  throw lastError;
}

function loadData() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  if (!fs.existsSync(DATA_FILE)) {
    db = { shares: {} };
    saveData();
    return;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || typeof parsed.shares !== 'object' || parsed.shares === null) {
      throw new Error('Unexpected data.json shape');
    }
    db = { shares: parsed.shares };
  } catch (err) {
    const backupFile = `${DATA_FILE}.backup-${Date.now()}`;
    fs.renameSync(DATA_FILE, backupFile);
    db = { shares: {} };
    saveData();
    console.warn(`data.json was unreadable (${err.message}). Moved it to ${path.basename(backupFile)} and started fresh.`);
  }
}

function removeStoredFile(storedName) {
  if (!storedName) return;
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(storedName)));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Could not remove stored file:', err.message);
  }
}

function deleteShare(code) {
  const share = db.shares[code];
  if (!share) return;
  delete db.shares[code];
  if (share.type === 'file') removeStoredFile(share.storedName);
  saveData();
}

// ---------------------------------------------------------------------------
// Small helpers (codes, hashing, validation)
// ---------------------------------------------------------------------------

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function safeEqualHex(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { passwordSalt: salt, passwordHash: hash };
}

function verifyPassword(password, share) {
  if (typeof password !== 'string') return false;
  const expected = Buffer.from(share.passwordHash, 'hex');
  const actual = crypto.scryptSync(password, share.passwordSalt, expected.length);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}

function normalizeCode(raw) {
  return String(raw || '').trim().toUpperCase();
}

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
    throw new HttpError(404, 'This share has expired.');
  }
  return share;
}

function pruneAccessTokens(share, now = Date.now()) {
  if (!Array.isArray(share.accessTokens)) share.accessTokens = [];
  share.accessTokens = share.accessTokens.filter((entry) => new Date(entry.expiresAt).getTime() > now);
}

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

// ---------------------------------------------------------------------------
// Rate limiting for opening shares (30 attempts per minute per IP)
// ---------------------------------------------------------------------------

const openAttempts = new Map();

function rateLimitOpen(req, res, next) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  let entry = openAttempts.get(ip);

  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS };
    openAttempts.set(ip, entry);
  }

  entry.count += 1;
  if (entry.count > RATE_LIMIT_MAX) {
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((entry.resetAt - now) / 1000))));
    return res.status(429).json({ error: 'Too many attempts. Please wait a minute and try again.' });
  }

  return next();
}

// ---------------------------------------------------------------------------
// Periodic cleanup
// ---------------------------------------------------------------------------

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

  for (const [ip, entry] of openAttempts) {
    if (entry.resetAt <= now) openAttempts.delete(ip);
  }

  if (changed) saveData();
}

// ---------------------------------------------------------------------------
// App setup
// ---------------------------------------------------------------------------

loadData();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '4mb' }));

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex'))
  }),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (req, file, cb) => {
    file.originalname = fixOriginalName(file.originalname);
    if (isBlockedFileName(file.originalname)) {
      return cb(new HttpError(400, 'This file type is not allowed.'));
    }
    return cb(null, true);
  }
});

// ---------------------------------------------------------------------------
// API routes
// ---------------------------------------------------------------------------

app.get('/api/health', (req, res) => {
  res.json({ ok: true });
});

app.post('/api/share/text', (req, res, next) => {
  try {
    const body = req.body || {};
    if (typeof body.text !== 'string' || body.text.length === 0 || body.text.trim().length === 0) {
      throw new HttpError(400, 'Text is required.');
    }
    if (body.text.length > MAX_TEXT_LENGTH) {
      throw new HttpError(400, `Text is too long. Maximum is ${MAX_TEXT_LENGTH} characters.`);
    }

    const options = parseShareOptions(body);
    const { share, creatorToken } = createShare({ type: 'text', text: body.text }, options);
    res.status(201).json({ code: share.code, expiresAt: share.expiresAt, creatorToken });
  } catch (err) {
    next(err);
  }
});

app.post('/api/share/file', (req, res, next) => {
  upload.single('file')(req, res, (uploadErr) => {
    if (uploadErr) return next(uploadErr);

    try {
      if (!req.file) throw new HttpError(400, 'Please choose a file to share.');

      const options = parseShareOptions(req.body || {});
      const { share, creatorToken } = createShare({
        type: 'file',
        originalName: req.file.originalname,
        storedName: req.file.filename,
        mime: req.file.mimetype || 'application/octet-stream',
        size: req.file.size
      }, options);

      return res.status(201).json({ code: share.code, expiresAt: share.expiresAt, creatorToken });
    } catch (err) {
      if (req.file) removeStoredFile(req.file.filename);
      return next(err);
    }
  });
});

app.get('/api/share/:code', rateLimitOpen, (req, res, next) => {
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

app.post('/api/share/:code/unlock', rateLimitOpen, (req, res, next) => {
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

app.get('/api/share/:code/download', (req, res, next) => {
  try {
    const share = getLiveShare(req.params.code);
    if (share.type !== 'file' || !share.storedName) {
      throw new HttpError(404, 'No file found for that code.');
    }

    const now = Date.now();
    pruneAccessTokens(share, now);
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const tokenHash = token ? sha256(token) : '';
    const tokenValid = Boolean(tokenHash) && share.accessTokens.some((entry) => safeEqualHex(entry.tokenHash, tokenHash));
    if (!tokenValid) throw new HttpError(403, 'Download token is missing, invalid or expired.');

    const filePath = path.join(UPLOAD_DIR, path.basename(share.storedName));
    if (!fs.existsSync(filePath)) {
      deleteShare(share.code);
      throw new HttpError(404, 'The shared file is no longer available.');
    }

    const wantsPreview = req.query.preview === '1';
    const inlineImage = wantsPreview && INLINE_IMAGE_TYPES.has(share.mime);
    const extension = path.extname(share.originalName).replace(/[^A-Za-z0-9.]/g, '');
    const fallbackName = `dropcode-${share.code}${extension}`;

    res.setHeader('Content-Type', inlineImage ? share.mime : 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `${inlineImage ? 'inline' : 'attachment'}; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(share.originalName)}`
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');

    return res.sendFile(filePath, (err) => {
      if (err) {
        if (!res.headersSent) next(new HttpError(404, 'The shared file is no longer available.'));
        return;
      }
      // A maxed-out file share is removed after a real download (previews do not remove it).
      if (!wantsPreview && hasReachedViewLimit(share)) {
        deleteShare(share.code);
      }
    });
  } catch (err) {
    return next(err);
  }
});

app.delete('/api/share/:code', (req, res, next) => {
  try {
    const share = getLiveShare(req.params.code);
    const creatorToken = req.get('x-creator-token');
    if (typeof creatorToken !== 'string' || !creatorToken || !safeEqualHex(sha256(creatorToken), share.creatorTokenHash)) {
      throw new HttpError(403, 'You are not allowed to delete this share.');
    }

    deleteShare(share.code);
    return res.json({ ok: true });
  } catch (err) {
    return next(err);
  }
});

app.use('/api', (req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

// Only public/ is served statically. uploads/ is never exposed directly.
app.use(express.static(PUBLIC_DIR));

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);

  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message });
  }

  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File is too large. Maximum size is 50 MB.' });
    }
    return res.status(400).json({ error: err.message || 'File upload failed.' });
  }

  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }

  if (err.type === 'entity.parse.failed' || err instanceof SyntaxError) {
    return res.status(400).json({ error: 'Invalid JSON body.' });
  }

  if (err.status >= 400 && err.status < 500 && err.expose) {
    return res.status(err.status).json({ error: 'Invalid request body.' });
  }

  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on the server.' });
});

setInterval(cleanupExpiredShares, 60 * 1000).unref();

app.listen(PORT, () => {
  console.log(`DropCode is running at http://localhost:${PORT}`);
});
