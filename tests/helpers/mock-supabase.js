'use strict';

// A small in-process stand-in for Supabase (PostgREST + Storage) used by tests.
// Postgres runs in-process through PGlite with the real supabase/schema.sql and
// supabase/storage.sql applied, so the SQL functions and constraints are tested
// for real. Storage objects are kept in a Map.

const fs = require('fs');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const { PGlite } = require('@electric-sql/pglite');

const ROOT_DIR = path.join(__dirname, '..', '..');

class MockError extends Error {
  constructor(status, body) {
    super((body && body.message) || 'Mock Supabase error');
    this.status = status;
    this.body = body;
  }
}

function toJson(value) {
  return JSON.parse(JSON.stringify(value, (key, item) => {
    if (typeof item === 'bigint') return Number(item);
    return item;
  }));
}

function sendJson(res, status, body, extraHeaders = {}) {
  if (res.writableEnded || res.destroyed) return;
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    ...extraHeaders
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

async function readJsonBody(req) {
  const raw = await readBody(req);
  if (!raw.length) return {};
  try {
    return JSON.parse(raw.toString('utf8'));
  } catch (err) {
    throw new MockError(400, { message: 'Invalid JSON body' });
  }
}

const SHARE_COLUMNS = [
  'code',
  'type',
  'created_at',
  'expires_at',
  'expiry_minutes',
  'max_views',
  'burn_after_read',
  'view_count',
  'blocked',
  'blocked_at',
  'uploaded',
  'text_content',
  'original_name',
  'stored_name',
  'mime',
  'size_bytes',
  'password_salt',
  'password_hash',
  'creator_token_hash',
  'access_tokens'
];

const PATCH_CASTS = {
  created_at: '::timestamptz',
  expires_at: '::timestamptz',
  blocked_at: '::timestamptz',
  access_tokens: '::jsonb',
  size_bytes: '::bigint'
};

const INSERT_SQL = `insert into public.shares (${SHARE_COLUMNS.join(', ')})
values ($1, $2, $3::timestamptz, $4::timestamptz, $5, $6, $7, $8, $9, $10::timestamptz, $11, $12, $13, $14, $15, $16::bigint, $17, $18, $19, $20::jsonb)
returning *`;

async function createMockSupabase({ serviceKey = 'test-service-key', bucket = 'dropcode-uploads' } = {}) {
  const db = new PGlite();

  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin;
    create schema if not exists storage;
    create table if not exists storage.buckets (
      id text primary key,
      name text not null,
      public boolean not null default false,
      file_size_limit bigint,
      allowed_mime_types text[]
    );
  `);
  await db.exec(fs.readFileSync(path.join(ROOT_DIR, 'supabase', 'schema.sql'), 'utf8'));
  await db.exec(fs.readFileSync(path.join(ROOT_DIR, 'supabase', 'storage.sql'), 'utf8'));

  const objects = new Map();
  const signedUploads = new Map();

  function assertAuth(req) {
    const apikey = req.headers.apikey;
    const authorization = req.headers.authorization;
    if (apikey !== serviceKey || authorization !== `Bearer ${serviceKey}`) {
      throw new MockError(401, { message: 'Invalid API key' });
    }
  }

  function objectKey(bucketId, storedName) {
    return `${bucketId}/${storedName}`;
  }

  async function handleRest(req, res, url, parts) {
    assertAuth(req);
    const method = req.method;

    if (parts[2] === 'shares') {
      const codeFilter = url.searchParams.get('code');

      if (method === 'POST') {
        const body = await readJsonBody(req);
        const row = {
          code: body.code,
          type: body.type,
          created_at: body.created_at === undefined ? new Date().toISOString() : body.created_at,
          expires_at: body.expires_at,
          expiry_minutes: body.expiry_minutes,
          max_views: body.max_views === undefined ? 0 : body.max_views,
          burn_after_read: body.burn_after_read === undefined ? false : body.burn_after_read,
          view_count: body.view_count === undefined ? 0 : body.view_count,
          blocked: body.blocked === undefined ? false : body.blocked,
          blocked_at: body.blocked_at === undefined ? null : body.blocked_at,
          uploaded: body.uploaded === undefined ? true : body.uploaded,
          text_content: body.text_content === undefined ? null : body.text_content,
          original_name: body.original_name === undefined ? null : body.original_name,
          stored_name: body.stored_name === undefined ? null : body.stored_name,
          mime: body.mime === undefined ? null : body.mime,
          size_bytes: body.size_bytes === undefined ? null : body.size_bytes,
          password_salt: body.password_salt === undefined ? null : body.password_salt,
          password_hash: body.password_hash === undefined ? null : body.password_hash,
          creator_token_hash: body.creator_token_hash,
          access_tokens: body.access_tokens === undefined ? [] : body.access_tokens
        };
        const params = SHARE_COLUMNS.map((column) => (
          column === 'access_tokens' ? JSON.stringify(row[column]) : row[column]
        ));
        const result = await db.query(INSERT_SQL, params);
        return sendJson(res, 201, toJson(result.rows));
      }

      if (method === 'GET') {
        let result;
        if (codeFilter && codeFilter.startsWith('eq.')) {
          result = await db.query('select * from public.shares where code = $1 limit 1', [codeFilter.slice(3)]);
        } else {
          result = await db.query('select * from public.shares');
        }
        return sendJson(res, 200, toJson(result.rows));
      }

      if (method === 'PATCH') {
        const body = await readJsonBody(req);
        const code = codeFilter && codeFilter.startsWith('eq.') ? codeFilter.slice(3) : null;
        if (!code) throw new MockError(400, { message: 'Missing code filter' });
        const sets = [];
        const params = [];
        for (const [column, value] of Object.entries(body)) {
          if (!SHARE_COLUMNS.includes(column) || column === 'code') continue;
          const cast = PATCH_CASTS[column] || '';
          const stored = column === 'access_tokens' ? JSON.stringify(value === undefined ? [] : value) : value;
          params.push(stored);
          sets.push(`${column} = $${params.length}${cast}`);
        }
        if (!sets.length) throw new MockError(400, { message: 'No fields to update' });
        params.push(code);
        const result = await db.query(
          `update public.shares set ${sets.join(', ')} where code = $${params.length} returning *`,
          params
        );
        return sendJson(res, 200, toJson(result.rows));
      }

      if (method === 'DELETE') {
        const code = codeFilter && codeFilter.startsWith('eq.') ? codeFilter.slice(3) : null;
        if (code) await db.query('delete from public.shares where code = $1', [code]);
        else await db.query('delete from public.shares');
        res.writeHead(204);
        return res.end();
      }

      throw new MockError(405, { message: 'Method not allowed' });
    }

    if (parts[2] === 'rate_limits' && method === 'DELETE') {
      const filter = url.searchParams.get('window_start') || '';
      if (filter.startsWith('lt.')) {
        await db.query('delete from public.rate_limits where window_start < $1::timestamptz', [filter.slice(3)]);
      } else {
        await db.query('delete from public.rate_limits');
      }
      res.writeHead(204);
      return res.end();
    }

    if (parts[2] === 'rpc' && method === 'POST') {
      const name = parts[3];
      const body = await readJsonBody(req);

      if (name === 'open_share') {
        const result = await db.query(
          'select public.open_share($1::text, $2::text, $3::timestamptz) as result',
          [
            body.p_code === undefined ? null : body.p_code,
            body.p_access_token_hash === undefined ? null : body.p_access_token_hash,
            body.p_access_token_expires_at === undefined ? null : body.p_access_token_expires_at
          ]
        );
        return sendJson(res, 200, toJson(result.rows[0].result));
      }

      if (name === 'consume_rate_limit') {
        const result = await db.query(
          'select * from public.consume_rate_limit($1::text, $2::int, $3::int)',
          [body.p_key, body.p_limit, body.p_window_seconds]
        );
        return sendJson(res, 200, toJson(result.rows));
      }

      if (name === 'cleanup_candidates') {
        const result = await db.query(
          'select * from public.cleanup_candidates($1::int)',
          [body.p_limit === undefined ? 100 : body.p_limit]
        );
        return sendJson(res, 200, toJson(result.rows));
      }

      throw new MockError(404, { message: `Function ${name} not found` });
    }

    throw new MockError(404, { message: 'Not found' });
  }

  async function handleStorage(req, res, url, parts) {
    const method = req.method;

    // Signed upload URL creation: POST /storage/v1/object/upload/sign/:bucket/:path
    if (parts[3] === 'upload' && parts[4] === 'sign' && parts[5]) {
      const bucketId = parts[5];
      const storedName = parts.slice(6).join('/');

      if (method === 'POST') {
        assertAuth(req);
        const bucketResult = await db.query('select id, file_size_limit from storage.buckets where id = $1', [bucketId]);
        if (!bucketResult.rows.length) {
          throw new MockError(404, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
        }
        const token = crypto.randomBytes(16).toString('hex');
        signedUploads.set(token, {
          key: objectKey(bucketId, storedName),
          expiresAt: Date.now() + 2 * 60 * 60 * 1000
        });
        const encodedPath = storedName.split('/').map(encodeURIComponent).join('/');
        return sendJson(res, 200, {
          url: `/object/upload/sign/${encodeURIComponent(bucketId)}/${encodedPath}?token=${token}`
        });
      }

      // Upload through the signed URL: PUT, authorized only by the token.
      if (method === 'PUT') {
        const key = objectKey(bucketId, storedName);
        const token = url.searchParams.get('token');
        const signed = token ? signedUploads.get(token) : null;
        if (!signed || signed.key !== key) {
          throw new MockError(400, { statusCode: '400', error: 'InvalidSignature', message: 'Invalid signed upload token' });
        }
        if (signed.expiresAt <= Date.now()) {
          signedUploads.delete(token);
          throw new MockError(400, { statusCode: '400', error: 'InvalidSignature', message: 'Signed upload URL has expired' });
        }

        const bucketResult = await db.query('select file_size_limit from storage.buckets where id = $1', [bucketId]);
        if (!bucketResult.rows.length) {
          throw new MockError(404, { statusCode: '404', error: 'Bucket not found', message: 'Bucket not found' });
        }

        const raw = await readBody(req);
        const contentTypeHeader = String(req.headers['content-type'] || '');
        let buffer;
        let contentType;
        let filename = '';

        if (contentTypeHeader.toLowerCase().startsWith('multipart/form-data')) {
          const form = await new Request('http://localhost/upload', {
            method: 'POST',
            headers: { 'content-type': contentTypeHeader },
            body: raw
          }).formData();
          let file = null;
          for (const [, value] of form.entries()) {
            if (value && typeof value === 'object') file = value;
          }
          if (!file) throw new MockError(400, { statusCode: '400', error: 'Bad Request', message: 'No file provided' });
          buffer = Buffer.from(await file.arrayBuffer());
          contentType = file.type || 'application/octet-stream';
          filename = file.name || '';
        } else {
          buffer = raw;
          contentType = contentTypeHeader || 'application/octet-stream';
        }

        const limit = bucketResult.rows[0].file_size_limit;
        if (limit !== null && limit !== undefined && buffer.length > Number(limit)) {
          throw new MockError(413, {
            statusCode: '413',
            error: 'Payload too large',
            message: 'The object exceeded the maximum allowed size'
          });
        }

        if (objects.has(key) && String(req.headers['x-upsert'] || '').toLowerCase() === 'false') {
          throw new MockError(409, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' });
        }

        objects.set(key, { buffer, contentType, filename });
        return sendJson(res, 200, { Key: key, Id: token });
      }

      throw new MockError(405, { message: 'Method not allowed' });
    }

    assertAuth(req);
    const bucketId = parts[3];
    const storedName = parts.slice(4).join('/');
    if (!bucketId) throw new MockError(404, { message: 'Not found' });

    if (method === 'DELETE' && !storedName) {
      const body = await readJsonBody(req);
      const prefixes = Array.isArray(body.prefixes) ? body.prefixes : [];
      const removed = [];
      for (const prefix of prefixes) {
        const key = objectKey(bucketId, prefix);
        if (objects.delete(key)) removed.push({ name: prefix });
      }
      return sendJson(res, 200, removed);
    }

    if (!storedName) throw new MockError(404, { message: 'Not found' });
    const key = objectKey(bucketId, storedName);

    if (method === 'HEAD') {
      const object = objects.get(key);
      if (!object) {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        return res.end();
      }
      const size = Number.isFinite(object.size) ? object.size : object.buffer.length;
      res.writeHead(200, {
        'Content-Type': object.contentType || 'application/octet-stream',
        'Content-Length': String(size)
      });
      return res.end();
    }

    if (method === 'GET') {
      const object = objects.get(key);
      if (!object) {
        throw new MockError(404, {
          statusCode: '404',
          error: 'not_found',
          message: 'Object not found'
        });
      }
      res.writeHead(200, {
        'Content-Type': object.contentType || 'application/octet-stream',
        'Content-Length': String(object.buffer.length),
        'Cache-Control': 'no-store'
      });
      return res.end(object.buffer);
    }

    throw new MockError(405, { message: 'Method not allowed' });
  }

  async function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const parts = url.pathname
      .split('/')
      .filter(Boolean)
      .map((part) => {
        try {
          return decodeURIComponent(part);
        } catch (err) {
          return part;
        }
      });

    if (parts[0] === 'rest' && parts[1] === 'v1') {
      await handleRest(req, res, url, parts);
      return;
    }
    if (parts[0] === 'storage' && parts[1] === 'v1' && parts[2] === 'object') {
      await handleStorage(req, res, url, parts);
      return;
    }
    throw new MockError(404, { message: 'Not found' });
  }

  const server = http.createServer((req, res) => {
    // Basic CORS so browsers can upload through signed URLs from another origin.
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', req.headers['access-control-request-headers'] || '*');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Type');
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      res.end();
      return;
    }
    handle(req, res).catch((err) => {
      if (res.writableEnded || res.destroyed) return;
      if (err instanceof MockError) {
        sendJson(res, err.status, err.body);
        return;
      }
      const status = err && err.code === '23505' ? 409 : 500;
      if (status === 500) console.error('[mock-supabase]', err);
      sendJson(res, status, {
        code: err && err.code ? err.code : 'MOCK_ERROR',
        message: err && err.message ? err.message : 'Mock Supabase failure',
        details: err && err.detail ? err.detail : null
      });
    });
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;

  async function reset() {
    await db.exec('delete from public.shares; delete from public.rate_limits;');
    objects.clear();
    signedUploads.clear();
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    await db.close();
  }

  async function query(text, params = []) {
    const result = await db.query(text, params);
    return result.rows;
  }

  return {
    url: `http://127.0.0.1:${port}`,
    port,
    serviceKey,
    bucket,
    db,
    objects,
    signedUploads,
    query,
    reset,
    close
  };
}

function countObjectKeys(objects, bucket = 'dropcode-uploads') {
  let count = 0;
  for (const key of objects.keys()) {
    if (key.startsWith(`${bucket}/`)) count += 1;
  }
  return count;
}

module.exports = { createMockSupabase, countObjectKeys };
