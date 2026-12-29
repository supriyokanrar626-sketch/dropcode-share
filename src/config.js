'use strict';

const fs = require('fs');
const path = require('path');
const { ROOT_DIR, DEFAULT_BUCKET } = require('./constants');

// Tiny, dependency-free .env loader for local development.
// On Vercel, variables come from Project Settings -> Environment Variables.
function loadDotEnv(file = path.join(ROOT_DIR, '.env')) {
  if (!fs.existsSync(file)) return;
  let content = '';
  try {
    content = fs.readFileSync(file, 'utf8');
  } catch (err) {
    return;
  }

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    const key = match[1];
    let value = match[2].trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function normalizeSupabaseUrl(raw) {
  const value = String(raw || '').trim().replace(/\/+$/, '');
  if (!value) return '';
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    return value;
  } catch (err) {
    return '';
  }
}

function loadConfig(env = process.env, { readDotEnv = true } = {}) {
  if (readDotEnv) loadDotEnv();

  const supabaseUrl = normalizeSupabaseUrl(env.SUPABASE_URL);
  const supabaseKey = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  const bucket = String(env.SUPABASE_BUCKET || DEFAULT_BUCKET).trim() || DEFAULT_BUCKET;
  const parsedPort = Number.parseInt(env.PORT, 10);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 && parsedPort < 65536 ? parsedPort : 3000;
  const cronSecret = String(env.CRON_SECRET || '').trim();

  const problems = [];
  if (!supabaseUrl) problems.push('SUPABASE_URL is missing or is not a valid http(s) URL');
  if (!supabaseKey) problems.push('SUPABASE_SERVICE_ROLE_KEY is missing');
  if (!/^[A-Za-z0-9._-]+$/.test(bucket)) problems.push('SUPABASE_BUCKET contains invalid characters');

  return {
    port,
    supabaseUrl,
    supabaseKey,
    bucket,
    cronSecret,
    configured: problems.length === 0,
    configError: problems.length
      ? `DropCode is not configured: ${problems.join('; ')}. See README.md for setup.`
      : null
  };
}

module.exports = { loadConfig, loadDotEnv, normalizeSupabaseUrl };
