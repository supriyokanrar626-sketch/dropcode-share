'use strict';

const path = require('path');

const ROOT_DIR = path.join(__dirname, '..');

// Codes are case-insensitive and avoid visually confusing characters (I, L, O, 0, 1).
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/;

const EXPIRY_OPTIONS = [10, 60, 1440, 10080];
const MAX_VIEWS_OPTIONS = [0, 1, 5];
const DEFAULT_EXPIRY_MINUTES = 60;
const DEFAULT_MAX_VIEWS = 0;

const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'com', 'scr']);
const INLINE_IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/bmp', 'image/avif']);

const MAX_TEXT_LENGTH = 200000;
const MAX_FILE_SIZE = 50 * 1024 * 1024;
const MAX_FILE_NAME_LENGTH = 255;
const ACCESS_TOKEN_TTL_MS = 10 * 60 * 1000;
// Pending file uploads expire after 2 hours (Supabase signed upload URLs live 2 hours too).
const UPLOAD_PENDING_TTL_MS = 2 * 60 * 60 * 1000;

const RATE_LIMIT_MAX = 30;
const RATE_LIMIT_WINDOW_SECONDS = 60;
const RATE_LIMIT_RETENTION_MS = 60 * 60 * 1000;

const CLEANUP_LAZY_INTERVAL_MS = 60 * 1000;
const CLEANUP_LAZY_BATCH = 20;
const CLEANUP_CRON_BATCH = 100;
const CLEANUP_CRON_MAX_BATCHES = 10;

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DEFAULT_BUCKET = 'dropcode-uploads';

module.exports = {
  ROOT_DIR,
  CODE_ALPHABET,
  CODE_PATTERN,
  EXPIRY_OPTIONS,
  MAX_VIEWS_OPTIONS,
  DEFAULT_EXPIRY_MINUTES,
  DEFAULT_MAX_VIEWS,
  BLOCKED_EXTENSIONS,
  INLINE_IMAGE_TYPES,
  MAX_TEXT_LENGTH,
  MAX_FILE_SIZE,
  MAX_FILE_NAME_LENGTH,
  ACCESS_TOKEN_TTL_MS,
  UPLOAD_PENDING_TTL_MS,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_SECONDS,
  RATE_LIMIT_RETENTION_MS,
  CLEANUP_LAZY_INTERVAL_MS,
  CLEANUP_LAZY_BATCH,
  CLEANUP_CRON_BATCH,
  CLEANUP_CRON_MAX_BATCHES,
  PUBLIC_DIR,
  DEFAULT_BUCKET
};
