const path = require('path');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DATA_FILE = path.join(__dirname, '..', 'data.json');
const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');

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

module.exports = {
  DATA_FILE,
  UPLOAD_DIR,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_MS,
  CODE_ALPHABET,
  EXPIRY_OPTIONS,
  MAX_VIEWS_OPTIONS,
  BLOCKED_EXTENSIONS,
  MAX_FILE_SIZE,
  MAX_TEXT_LENGTH,
  INLINE_IMAGE_TYPES,
  ACCESS_TOKEN_TTL_MS,
  PUBLIC_DIR,
  PORT
};
