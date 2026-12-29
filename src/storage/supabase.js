'use strict';

// Minimal Supabase client built on the REST APIs (PostgREST + Storage).
// Keeping it to plain fetch means the only runtime dependency is Express.
// Only the service-role/secret key is used here, and it never reaches the browser.

const { isCodeFormat } = require('../lib/codes');

class SupabaseError extends Error {
  constructor(message, status = 0, details = null) {
    super(message);
    this.name = 'SupabaseError';
    this.status = status;
    this.details = details;
  }
}

class CodeConflictError extends Error {
  constructor() {
    super('Share code already exists');
    this.name = 'CodeConflictError';
    this.code = 'CODE_CONFLICT';
  }
}

const REST_TIMEOUT_MS = 15000;
const STORAGE_TIMEOUT_MS = 15000;
const STORAGE_DOWNLOAD_TIMEOUT_MS = 120000;

function encodePath(path) {
  return String(path).split('/').map(encodeURIComponent).join('/');
}

function normalizeAccessTokens(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry) => entry && typeof entry.tokenHash === 'string' && typeof entry.expiresAt === 'string')
    .map((entry) => ({ tokenHash: entry.tokenHash, expiresAt: entry.expiresAt }));
}

function rowToShare(row) {
  if (!row) return null;
  return {
    code: row.code,
    type: row.type,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    expiryMinutes: Number(row.expiry_minutes),
    maxViews: Number(row.max_views),
    burnAfterRead: Boolean(row.burn_after_read),
    viewCount: Number(row.view_count),
    blocked: Boolean(row.blocked),
    blockedAt: row.blocked_at || null,
    uploaded: Boolean(row.uploaded),
    text: row.text_content === undefined ? null : row.text_content,
    originalName: row.original_name || null,
    storedName: row.stored_name || null,
    mime: row.mime || null,
    size: row.size_bytes === null || row.size_bytes === undefined ? null : Number(row.size_bytes),
    passwordSalt: row.password_salt || null,
    passwordHash: row.password_hash || null,
    creatorTokenHash: row.creator_token_hash,
    accessTokens: normalizeAccessTokens(row.access_tokens)
  };
}

function shareToRow(share) {
  return {
    code: share.code,
    type: share.type,
    created_at: share.createdAt,
    expires_at: share.expiresAt,
    expiry_minutes: share.expiryMinutes,
    max_views: share.maxViews,
    burn_after_read: Boolean(share.burnAfterRead),
    view_count: share.viewCount || 0,
    blocked: Boolean(share.blocked),
    blocked_at: share.blockedAt || null,
    uploaded: share.uploaded !== false,
    text_content: share.type === 'text' ? share.text : null,
    original_name: share.type === 'file' ? share.originalName : null,
    stored_name: share.type === 'file' ? share.storedName : null,
    mime: share.type === 'file' ? share.mime : null,
    size_bytes: share.type === 'file' ? share.size : null,
    password_salt: share.passwordSalt || null,
    password_hash: share.passwordHash || null,
    creator_token_hash: share.creatorTokenHash,
    access_tokens: Array.isArray(share.accessTokens) ? share.accessTokens : []
  };
}

const PATCH_FIELDS = {
  uploaded: 'uploaded',
  createdAt: 'created_at',
  expiresAt: 'expires_at',
  size: 'size_bytes',
  viewCount: 'view_count',
  blocked: 'blocked',
  blockedAt: 'blocked_at',
  accessTokens: 'access_tokens'
};

function patchToRow(patch) {
  const row = {};
  for (const [key, column] of Object.entries(PATCH_FIELDS)) {
    if (Object.prototype.hasOwnProperty.call(patch, key)) row[column] = patch[key];
  }
  return row;
}

function createSupabaseStore(config, { fetchImpl = (url, options) => fetch(url, options) } = {}) {
  const baseUrl = config.supabaseUrl.replace(/\/+$/, '');
  const restUrl = `${baseUrl}/rest/v1`;
  const storageUrl = `${baseUrl}/storage/v1`;
  const bucket = config.bucket;
  const authHeaders = {
    apikey: config.supabaseKey,
    Authorization: `Bearer ${config.supabaseKey}`
  };

  async function request(url, { timeoutMs = REST_TIMEOUT_MS, ...init } = {}) {
    try {
      return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(timeoutMs) });
    } catch (err) {
      const timedOut = err && (err.name === 'TimeoutError' || err.name === 'AbortError');
      throw new SupabaseError(`Supabase request failed: ${timedOut ? 'request timed out' : err.message}`);
    }
  }

  async function errorFromResponse(response, context) {
    let text = '';
    try {
      text = await response.text();
    } catch (err) {
      // Ignore unreadable error bodies.
    }
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch (err) {
      // Not JSON.
    }
    const detail = body && (body.message || body.error_description || body.error || body.msg);
    const message = detail ? String(detail) : (text.slice(0, 200) || `HTTP ${response.status}`);
    return new SupabaseError(`${context}: ${message}`, response.status, body);
  }

  async function rest(pathname, { method = 'GET', query, body, headers = {}, timeoutMs = REST_TIMEOUT_MS } = {}) {
    const url = new URL(`${restUrl}${pathname}`);
    if (query) {
      for (const [key, value] of Object.entries(query)) {
        if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
      }
    }

    const response = await request(url.toString(), {
      method,
      headers: {
        ...authHeaders,
        Accept: 'application/json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...headers
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      timeoutMs
    });

    if (!response.ok) throw await errorFromResponse(response, `Supabase ${method} ${pathname}`);
    if (response.status === 204) return null;
    const text = await response.text();
    if (!text) return null;
    try {
      return JSON.parse(text);
    } catch (err) {
      return null;
    }
  }

  function encodeBucketAndPath(storedName) {
    return `${encodeURIComponent(bucket)}/${encodePath(storedName)}`;
  }

  // ---------------------------------------------------------------------------
  // Postgres (via PostgREST)
  // ---------------------------------------------------------------------------

  async function insertShare(share) {
    let result;
    try {
      result = await rest('/shares', {
        method: 'POST',
        body: shareToRow(share),
        headers: { Prefer: 'return=representation' }
      });
    } catch (err) {
      if (err instanceof SupabaseError && err.status === 409) throw new CodeConflictError();
      throw err;
    }
    const row = Array.isArray(result) ? result[0] : result;
    if (!row) throw new SupabaseError('Supabase returned no row after inserting a share');
    return rowToShare(row);
  }

  async function getShare(code) {
    if (!isCodeFormat(code)) return null;
    const result = await rest('/shares', {
      query: { code: `eq.${code}`, select: '*', limit: '1' }
    });
    return Array.isArray(result) && result[0] ? rowToShare(result[0]) : null;
  }

  async function updateShare(code, patch) {
    const body = patchToRow(patch);
    if (Object.keys(body).length === 0) throw new Error('updateShare called without any fields');
    const result = await rest('/shares', {
      method: 'PATCH',
      query: { code: `eq.${code}`, select: '*' },
      body,
      headers: { Prefer: 'return=representation' }
    });
    const row = Array.isArray(result) ? result[0] : result;
    return row ? rowToShare(row) : null;
  }

  async function deleteShareRow(code) {
    await rest('/shares', {
      method: 'DELETE',
      query: { code: `eq.${code}` },
      headers: { Prefer: 'return=minimal' }
    });
  }

  async function openShare(code, accessTokenHash, accessTokenExpiresAt) {
    return rest('/rpc/open_share', {
      method: 'POST',
      body: {
        p_code: code,
        p_access_token_hash: accessTokenHash || null,
        p_access_token_expires_at: accessTokenExpiresAt || null
      }
    });
  }

  async function consumeRateLimit(key, limit, windowSeconds) {
    const result = await rest('/rpc/consume_rate_limit', {
      method: 'POST',
      body: { p_key: key, p_limit: limit, p_window_seconds: windowSeconds }
    });
    const row = Array.isArray(result) ? result[0] : result;
    return {
      allowed: Boolean(row && row.allowed),
      retryAfter: Math.max(1, Number(row && row.retry_after) || windowSeconds)
    };
  }

  async function cleanupCandidates(limit) {
    const result = await rest('/rpc/cleanup_candidates', {
      method: 'POST',
      body: { p_limit: limit }
    });
    const rows = Array.isArray(result) ? result : (result ? [result] : []);
    return rows.map(rowToShare);
  }

  async function deleteOldRateLimits(cutoffIso) {
    await rest('/rate_limits', {
      method: 'DELETE',
      query: { window_start: `lt.${cutoffIso}` },
      headers: { Prefer: 'return=minimal' }
    });
  }

  // ---------------------------------------------------------------------------
  // Storage (private bucket)
  // ---------------------------------------------------------------------------

  async function createSignedUploadUrl(storedName) {
    const response = await request(`${storageUrl}/object/upload/sign/${encodeBucketAndPath(storedName)}`, {
      method: 'POST',
      headers: { ...authHeaders, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: '{}',
      timeoutMs: STORAGE_TIMEOUT_MS
    });
    if (!response.ok) throw await errorFromResponse(response, 'Supabase createSignedUploadUrl');
    const data = await response.json().catch(() => null);
    if (!data || typeof data.url !== 'string') {
      throw new SupabaseError('Supabase createSignedUploadUrl returned an unexpected response');
    }
    if (/^https?:\/\//i.test(data.url)) return data.url;
    return `${storageUrl}${data.url.startsWith('/') ? '' : '/'}${data.url}`;
  }

  async function inspectUpload(storedName) {
    const response = await request(`${storageUrl}/object/${encodeBucketAndPath(storedName)}`, {
      method: 'HEAD',
      headers: { ...authHeaders },
      timeoutMs: STORAGE_TIMEOUT_MS
    });
    if (response.status === 400 || response.status === 404) return { exists: false, size: null };
    if (!response.ok) throw await errorFromResponse(response, 'Supabase inspectUpload');
    const rawLength = response.headers.get('content-length');
    const length = rawLength === null ? NaN : Number(rawLength);
    return { exists: true, size: Number.isFinite(length) && length >= 0 ? length : null };
  }

  async function downloadFile(storedName) {
    const response = await request(`${storageUrl}/object/${encodeBucketAndPath(storedName)}`, {
      method: 'GET',
      headers: { ...authHeaders },
      timeoutMs: STORAGE_DOWNLOAD_TIMEOUT_MS
    });
    if (response.status === 400 || response.status === 404) return null;
    if (!response.ok) throw await errorFromResponse(response, 'Supabase downloadFile');
    if (!response.body) return null;
    return response;
  }

  async function removeFile(storedName) {
    const response = await request(`${storageUrl}/object/${encodeURIComponent(bucket)}`, {
      method: 'DELETE',
      headers: { ...authHeaders, Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ prefixes: [storedName] }),
      timeoutMs: STORAGE_TIMEOUT_MS
    });
    // Deleting a missing object (or from a missing bucket) is already the desired state.
    if (response.status === 404) return;
    if (!response.ok) throw await errorFromResponse(response, 'Supabase removeFile');
  }

  return {
    insertShare,
    getShare,
    updateShare,
    deleteShareRow,
    openShare,
    consumeRateLimit,
    cleanupCandidates,
    deleteOldRateLimits,
    createSignedUploadUrl,
    inspectUpload,
    downloadFile,
    removeFile
  };
}

module.exports = { createSupabaseStore, SupabaseError, CodeConflictError };
