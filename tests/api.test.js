'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockSupabase, countObjectKeys } = require('./helpers/mock-supabase');

const state = { mock: null, server: null, baseUrl: '' };

test.before(async () => {
  const mock = await createMockSupabase();
  state.mock = mock;

  process.env.SUPABASE_URL = mock.url;
  process.env.SUPABASE_SERVICE_ROLE_KEY = mock.serviceKey;
  process.env.SUPABASE_BUCKET = mock.bucket;
  process.env.CRON_SECRET = 'test-cron-secret';

  const app = require('../src/app');
  await new Promise((resolve) => {
    state.server = app.listen(0, '127.0.0.1', resolve);
  });
  state.baseUrl = `http://127.0.0.1:${state.server.address().port}`;
});

test.after(async () => {
  if (state.server) await new Promise((resolve) => state.server.close(resolve));
  if (state.mock) await state.mock.close();
});

test.beforeEach(async () => {
  await state.mock.reset();
});

async function request(method, pathname, { body, headers = {}, raw = false } = {}) {
  const requestHeaders = new Headers(headers);
  const init = { method, headers: requestHeaders };
  if (body !== undefined) {
    if (typeof body === 'string' || Buffer.isBuffer(body)) {
      init.body = body;
    } else {
      if (!requestHeaders.has('content-type')) requestHeaders.set('content-type', 'application/json');
      init.body = JSON.stringify(body);
    }
  }
  if (!requestHeaders.has('accept')) requestHeaders.set('accept', 'application/json');

  const response = await fetch(`${state.baseUrl}${pathname}`, init);
  if (raw) return response;
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch (err) {
    json = null;
  }
  return { status: response.status, headers: response.headers, body: json, text };
}

async function uploadToSignedUrl(uploadUrl, buffer, filename, mime) {
  const form = new FormData();
  form.append('cacheControl', '3600');
  form.append('', new File([buffer], filename, { type: mime }));
  return fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'x-upsert': 'false', Accept: 'application/json' },
    body: form
  });
}

async function waitFor(check, { timeoutMs = 3000, intervalMs = 20 } = {}) {
  const start = Date.now();
  for (;;) {
    if (await check()) return;
    if (Date.now() - start >= timeoutMs) throw new Error('waitFor timed out');
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

async function initAndUploadFile(body, fileBuffer, filename, mime) {
  const init = await request('POST', '/api/share/file/init', { body });
  assert.equal(init.status, 201, `init failed: ${JSON.stringify(init.body)}`);
  const upload = await uploadToSignedUrl(init.body.uploadUrl, fileBuffer, filename, mime);
  assert.equal(upload.status, 200);
  const complete = await request('POST', '/api/share/file/complete', {
    body: { code: init.body.code },
    headers: { 'x-creator-token': init.body.creatorToken }
  });
  assert.equal(complete.status, 200, `complete failed: ${JSON.stringify(complete.body)}`);
  return { ...init.body, expiresAt: complete.body.expiresAt };
}

// ---------------------------------------------------------------------------
// Basics
// ---------------------------------------------------------------------------

test('health, static frontend and unknown API routes', async () => {
  const health = await request('GET', '/api/health');
  assert.equal(health.status, 200);
  assert.deepEqual(health.body, { ok: true });

  const html = await request('GET', '/');
  assert.equal(html.status, 200);
  assert.match(html.headers.get('content-type'), /text\/html/);
  for (const id of ['shareBtn', 'openBtn', 'mySharesList', 'successPanel', 'receivedPanel', 'shareNameInput', 'unlockPasswordInput']) {
    assert.match(html.text, new RegExp(`id="${id}"`), `missing #${id}`);
  }

  const js = await request('GET', '/app.js');
  assert.equal(js.status, 200);
  assert.match(js.text, /\/api\/share\/file\/init/);
  assert.match(js.text, /\/api\/share\/file\/complete/);

  const missing = await request('GET', '/api/does-not-exist');
  assert.equal(missing.status, 404);
  assert.deepEqual(missing.body, { error: 'API route not found.' });

  const rootApi = await request('GET', '/api');
  assert.equal(rootApi.status, 404);

  const traversal = await request('GET', '/..%2f..%2fsrc%2fconfig.js');
  assert.notEqual(traversal.status, 200);
});

test('request validation', async () => {
  let res = await request('POST', '/api/share/text', { body: {} });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Text is required.');

  res = await request('POST', '/api/share/text', { body: { text: '   \n\t ' } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Text is required.');

  res = await request('POST', '/api/share/text', { body: { text: 'x'.repeat(200001) } });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /too long/);

  res = await request('POST', '/api/share/text', { body: { text: 'hi', expiryMinutes: 15 } });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /expiryMinutes/);

  res = await request('POST', '/api/share/text', { body: { text: 'hi', maxViews: 3 } });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /maxViews/);

  res = await request('POST', '/api/share/text', { body: { text: 'hi', password: '123' } });
  assert.equal(res.status, 400);
  assert.match(res.body.error, /at least 4/);

  res = await request('POST', '/api/share/text', { body: { text: 'hi', expiryMinutes: '60', maxViews: '5' } });
  assert.equal(res.status, 201);

  res = await request('POST', '/api/share/text', {
    body: '{not json',
    headers: { 'content-type': 'application/json' }
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Invalid JSON body.');

  res = await request('POST', '/api/share/text', { body: { text: 'x'.repeat(5 * 1024 * 1024) } });
  assert.equal(res.status, 413);
  assert.equal(res.body.error, 'Request body is too large.');

  res = await request('GET', '/api/share/AB');
  assert.equal(res.status, 404);
  assert.equal(res.body.error, 'No share found for that code.');
});

// ---------------------------------------------------------------------------
// Text shares
// ---------------------------------------------------------------------------

test('text share lifecycle: create, open counts views, delete with creator token', async () => {
  const created = await request('POST', '/api/share/text', {
    body: { text: 'hello\nworld', expiryMinutes: 60, maxViews: 0 }
  });
  assert.equal(created.status, 201);
  const { code, creatorToken, expiresAt } = created.body;
  assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/);
  assert.match(creatorToken, /^[0-9a-f]{64}$/);
  assert.ok(new Date(expiresAt).getTime() > Date.now() + 59 * 60 * 1000);

  // The creator token is only stored as a hash.
  let rows = await state.mock.query('select creator_token_hash from public.shares where code = $1', [code]);
  assert.notEqual(rows[0].creator_token_hash, creatorToken);

  const opened = await request('GET', `/api/share/${code.toLowerCase()}`);
  assert.equal(opened.status, 200);
  assert.equal(opened.body.code, code);
  assert.equal(opened.body.type, 'text');
  assert.equal(opened.body.text, 'hello\nworld');
  assert.equal(opened.body.viewCount, 1);
  assert.equal(opened.body.maxViews, 0);
  assert.equal(opened.body.burnAfterRead, false);
  assert.equal(opened.body.accessToken, null);
  assert.equal(opened.body.file, null);
  assert.equal(typeof opened.body.expiresAt, 'string');
  for (const secret of ['creatorTokenHash', 'passwordHash', 'passwordSalt', 'accessTokens', 'creatorToken']) {
    assert.equal(Object.prototype.hasOwnProperty.call(opened.body, secret), false, `leaked ${secret}`);
  }

  const openedAgain = await request('GET', `/api/share/${code}`);
  assert.equal(openedAgain.status, 200);
  assert.equal(openedAgain.body.viewCount, 2);

  const noToken = await request('DELETE', `/api/share/${code}`);
  assert.equal(noToken.status, 403);
  const wrongToken = await request('DELETE', `/api/share/${code}`, {
    headers: { 'x-creator-token': 'a'.repeat(64) }
  });
  assert.equal(wrongToken.status, 403);

  const deleted = await request('DELETE', `/api/share/${code}`, {
    headers: { 'x-creator-token': creatorToken }
  });
  assert.equal(deleted.status, 200);
  assert.deepEqual(deleted.body, { ok: true });

  const gone = await request('GET', `/api/share/${code}`);
  assert.equal(gone.status, 404);
  assert.equal(gone.body.error, 'No share found for that code.');

  const goneDelete = await request('DELETE', `/api/share/${code}`, {
    headers: { 'x-creator-token': creatorToken }
  });
  assert.equal(goneDelete.status, 404);

  rows = await state.mock.query('select count(*)::int as n from public.shares where code = $1', [code]);
  assert.equal(rows[0].n, 0);
});

test('expired shares are rejected', async () => {
  const created = await request('POST', '/api/share/text', { body: { text: 'later' } });
  const { code, creatorToken } = created.body;
  await state.mock.query(
    "update public.shares set expires_at = now() - interval '1 minute' where code = $1",
    [code]
  );

  const opened = await request('GET', `/api/share/${code}`);
  assert.equal(opened.status, 404);
  assert.equal(opened.body.error, 'This share has expired.');

  const deleted = await request('DELETE', `/api/share/${code}`, {
    headers: { 'x-creator-token': creatorToken }
  });
  assert.equal(deleted.status, 404);
  assert.equal(deleted.body.error, 'This share has expired.');
});

test('max views and burn after read for text shares', async () => {
  const one = await request('POST', '/api/share/text', { body: { text: 'one-time', maxViews: 1 } });
  const first = await request('GET', `/api/share/${one.body.code}`);
  assert.equal(first.status, 200);
  assert.equal(first.body.text, 'one-time');
  assert.equal(first.body.viewCount, 1);
  assert.equal(first.body.maxViews, 1);

  const second = await request('GET', `/api/share/${one.body.code}`);
  assert.equal(second.status, 404);
  assert.equal(second.body.error, 'No share found for that code.');
  const rows = await state.mock.query('select count(*)::int as n from public.shares where code = $1', [one.body.code]);
  assert.equal(rows[0].n, 0);

  const burn = await request('POST', '/api/share/text', {
    body: { text: 'burn', burnAfterRead: true, maxViews: 0 }
  });
  assert.equal(burn.status, 201);
  const burnRows = await state.mock.query(
    'select max_views, burn_after_read from public.shares where code = $1',
    [burn.body.code]
  );
  assert.equal(burnRows[0].max_views, 1);
  assert.equal(burnRows[0].burn_after_read, true);
  const burnOpened = await request('GET', `/api/share/${burn.body.code}`);
  assert.equal(burnOpened.status, 200);
  assert.equal(burnOpened.body.burnAfterRead, true);
  assert.equal(burnOpened.body.maxViews, 1);
  assert.equal((await request('GET', `/api/share/${burn.body.code}`)).status, 404);

  const five = await request('POST', '/api/share/text', { body: { text: 'five', maxViews: 5 } });
  for (let i = 1; i <= 5; i += 1) {
    const res = await request('GET', `/api/share/${five.body.code}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.viewCount, i);
  }
  const sixth = await request('GET', `/api/share/${five.body.code}`);
  assert.equal(sixth.status, 404);
});

// ---------------------------------------------------------------------------
// Password protected shares
// ---------------------------------------------------------------------------

test('password-protected text and file shares', async () => {
  const created = await request('POST', '/api/share/text', {
    body: { text: 'secret note', password: 'hunter2', maxViews: 5 }
  });
  assert.equal(created.status, 201);
  const { code, creatorToken } = created.body;

  let rows = await state.mock.query('select view_count, password_hash, password_salt from public.shares where code = $1', [code]);
  assert.notEqual(rows[0].password_hash, 'hunter2');
  assert.ok(rows[0].password_salt);
  assert.equal(rows[0].view_count, 0);

  const locked = await request('GET', `/api/share/${code}`);
  assert.equal(locked.status, 200);
  assert.deepEqual(locked.body, { passwordRequired: true, type: 'text' });
  const lockedAgain = await request('GET', `/api/share/${code}`);
  assert.deepEqual(lockedAgain.body, { passwordRequired: true, type: 'text' });
  rows = await state.mock.query('select view_count from public.shares where code = $1', [code]);
  assert.equal(rows[0].view_count, 0);

  const wrong = await request('POST', `/api/share/${code}/unlock`, { body: { password: 'nope' } });
  assert.equal(wrong.status, 401);
  assert.equal(wrong.body.error, 'Incorrect password.');

  const missing = await request('POST', `/api/share/${code}/unlock`, { body: {} });
  assert.equal(missing.status, 400);
  assert.equal(missing.body.error, 'Password is required.');

  rows = await state.mock.query('select view_count from public.shares where code = $1', [code]);
  assert.equal(rows[0].view_count, 0);

  const unlocked = await request('POST', `/api/share/${code}/unlock`, { body: { password: 'hunter2' } });
  assert.equal(unlocked.status, 200);
  assert.equal(unlocked.body.text, 'secret note');
  assert.equal(unlocked.body.viewCount, 1);

  const plain = await request('POST', '/api/share/text', { body: { text: 'public' } });
  const unlockPlain = await request('POST', `/api/share/${plain.body.code}/unlock`, { body: { password: 'whatever' } });
  assert.equal(unlockPlain.status, 400);
  assert.equal(unlockPlain.body.error, 'This share does not need a password.');

  // Password-protected file share
  const init = await request('POST', '/api/share/file/init', {
    body: { filename: 'locked.txt', size: 6, mime: 'text/plain', password: 'filepass' }
  });
  assert.equal(init.status, 201);
  const upload = await uploadToSignedUrl(init.body.uploadUrl, Buffer.from('secret'), 'locked.txt', 'text/plain');
  assert.equal(upload.status, 200);
  const complete = await request('POST', '/api/share/file/complete', {
    body: { code: init.body.code },
    headers: { 'x-creator-token': init.body.creatorToken }
  });
  assert.equal(complete.status, 200);

  const fileLocked = await request('GET', `/api/share/${init.body.code}`);
  assert.equal(fileLocked.status, 200);
  assert.deepEqual(fileLocked.body, { passwordRequired: true, type: 'file' });

  const fileWrong = await request('POST', `/api/share/${init.body.code}/unlock`, { body: { password: 'bad' } });
  assert.equal(fileWrong.status, 401);
  rows = await state.mock.query('select view_count from public.shares where code = $1', [init.body.code]);
  assert.equal(rows[0].view_count, 0);

  const fileUnlocked = await request('POST', `/api/share/${init.body.code}/unlock`, { body: { password: 'filepass' } });
  assert.equal(fileUnlocked.status, 200);
  assert.equal(fileUnlocked.body.type, 'file');
  assert.equal(fileUnlocked.body.file.name, 'locked.txt');
  assert.ok(fileUnlocked.body.accessToken);

  const download = await request(
    'GET',
    `/api/share/${init.body.code}/download?token=${fileUnlocked.body.accessToken}`,
    { raw: true }
  );
  assert.equal(download.status, 200);
  assert.equal(await download.text(), 'secret');

  await request('DELETE', `/api/share/${code}`, { headers: { 'x-creator-token': creatorToken } });
  await request('DELETE', `/api/share/${init.body.code}`, { headers: { 'x-creator-token': init.body.creatorToken } });
  assert.equal(countObjectKeys(state.mock.objects), 0);
});

// ---------------------------------------------------------------------------
// File shares
// ---------------------------------------------------------------------------

test('file share: init, direct upload, complete, download, delete', async () => {
  const content = Buffer.from('Hello file share!\n');
  const init = await request('POST', '/api/share/file/init', {
    body: { filename: 'hello.txt', size: content.length, mime: 'text/plain', expiryMinutes: 60, maxViews: 0 }
  });
  assert.equal(init.status, 201);
  const { code, creatorToken, uploadUrl } = init.body;
  assert.match(code, /^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{4}$/);
  assert.match(creatorToken, /^[0-9a-f]{64}$/);
  assert.match(uploadUrl, /^http:\/\/127\.0\.0\.1:\d+\/storage\/v1\/object\/upload\/sign\//);

  // Pending upload: not openable yet, expires 2h after init rather than 60 minutes.
  const early = await request('GET', `/api/share/${code}`);
  assert.equal(early.status, 404);
  assert.equal(early.body.error, 'No share found for that code.');
  const pendingMs = new Date(init.body.expiresAt).getTime();
  assert.ok(pendingMs > Date.now() + 119 * 60 * 1000);

  const wrongComplete = await request('POST', '/api/share/file/complete', {
    body: { code },
    headers: { 'x-creator-token': 'b'.repeat(64) }
  });
  assert.equal(wrongComplete.status, 403);

  const earlyComplete = await request('POST', '/api/share/file/complete', {
    body: { code },
    headers: { 'x-creator-token': creatorToken }
  });
  assert.equal(earlyComplete.status, 400);
  assert.equal(earlyComplete.body.error, 'The file upload has not completed yet. Please try again.');

  const upload = await uploadToSignedUrl(uploadUrl, content, 'hello.txt', 'text/plain');
  assert.equal(upload.status, 200);
  assert.equal(countObjectKeys(state.mock.objects), 1);
  const stored = [...state.mock.objects.values()][0];
  assert.equal(stored.buffer.toString(), content.toString());
  assert.equal(stored.filename, 'hello.txt');
  assert.equal(stored.contentType, 'text/plain');

  // Backdate the pending row to prove completion resets created_at/expires_at from completion time.
  await state.mock.query(
    "update public.shares set created_at = now() - interval '90 minutes', expires_at = now() + interval '30 minutes' where code = $1",
    [code]
  );

  const beforeCompleteMs = Date.now();
  const complete = await request('POST', '/api/share/file/complete', {
    body: { code },
    headers: { 'x-creator-token': creatorToken }
  });
  assert.equal(complete.status, 200);
  assert.equal(complete.body.code, code);
  const expiresMs = new Date(complete.body.expiresAt).getTime();
  assert.ok(expiresMs > beforeCompleteMs + 59 * 60 * 1000);
  assert.ok(expiresMs < Date.now() + 61 * 60 * 1000);

  const completeAgain = await request('POST', '/api/share/file/complete', {
    body: { code },
    headers: { 'x-creator-token': creatorToken }
  });
  assert.equal(completeAgain.status, 200);
  assert.equal(completeAgain.body.expiresAt, complete.body.expiresAt);

  const rows = await state.mock.query(
    'select uploaded, size_bytes, created_at, expires_at from public.shares where code = $1',
    [code]
  );
  assert.equal(rows[0].uploaded, true);
  assert.equal(Number(rows[0].size_bytes), content.length);
  assert.ok(new Date(rows[0].created_at).getTime() > beforeCompleteMs - 1000);
  assert.equal(new Date(rows[0].expires_at).getTime(), expiresMs);

  const opened = await request('GET', `/api/share/${code}`);
  assert.equal(opened.status, 200);
  assert.equal(opened.body.type, 'file');
  assert.equal(opened.body.text, null);
  assert.deepEqual(opened.body.file, { name: 'hello.txt', size: content.length, mime: 'text/plain' });
  assert.equal(opened.body.viewCount, 1);
  assert.equal(opened.body.maxViews, 0);
  assert.equal(opened.body.burnAfterRead, false);
  assert.match(opened.body.accessToken, /^[0-9a-f]{64}$/);

  const noToken = await request('GET', `/api/share/${code}/download`);
  assert.equal(noToken.status, 403);
  const badToken = await request('GET', `/api/share/${code}/download?token=${'c'.repeat(64)}`);
  assert.equal(badToken.status, 403);

  const download = await request('GET', `/api/share/${code}/download?token=${opened.body.accessToken}`, { raw: true });
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('content-type'), 'application/octet-stream');
  assert.match(
    download.headers.get('content-disposition'),
    /^attachment; filename="dropcode-[A-Z0-9]{4}\.txt"; filename\*=UTF-8''hello\.txt$/
  );
  assert.equal(download.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(download.headers.get('cache-control'), 'no-store');
  assert.equal(await download.text(), content.toString());

  // maxViews 0: share survives downloads
  const stillThere = await request('GET', `/api/share/${code}`);
  assert.equal(stillThere.status, 200);
  assert.equal(stillThere.body.viewCount, 2);

  await request('DELETE', `/api/share/${code}`, { headers: { 'x-creator-token': creatorToken } });
  assert.equal(countObjectKeys(state.mock.objects), 0);
  assert.equal((await request('GET', `/api/share/${code}`)).status, 404);
});

test('file limits: preview does not consume, real download removes a maxed share, burn after read', async () => {
  const png = Buffer.from('89504e470d0a1a0a0000000d4948445200000001', 'hex');
  const init = await initAndUploadFile(
    { filename: 'pixel.png', size: png.length, mime: 'image/png', maxViews: 1 },
    png,
    'pixel.png',
    'image/png'
  );

  const opened = await request('GET', `/api/share/${init.code}`);
  assert.equal(opened.status, 200);
  const token = opened.body.accessToken;

  // A second open is blocked immediately, but the issued download token still works.
  const blocked = await request('GET', `/api/share/${init.code}`);
  assert.equal(blocked.status, 404);
  assert.equal(blocked.body.error, 'This share has expired or reached its view limit.');

  const preview = await request('GET', `/api/share/${init.code}/download?token=${token}&preview=1`, { raw: true });
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get('content-type'), 'image/png');
  assert.match(
    preview.headers.get('content-disposition'),
    /^inline; filename="dropcode-[A-Z0-9]{4}\.png"; filename\*=UTF-8''pixel\.png$/
  );
  assert.equal((await preview.arrayBuffer()).byteLength, png.length);

  let rows = await state.mock.query('select count(*)::int as n from public.shares where code = $1', [init.code]);
  assert.equal(rows[0].n, 1);
  assert.equal(countObjectKeys(state.mock.objects), 1);

  const download = await request('GET', `/api/share/${init.code}/download?token=${token}`, { raw: true });
  assert.equal(download.status, 200);
  assert.equal(download.headers.get('content-type'), 'application/octet-stream');
  assert.match(download.headers.get('content-disposition'), /^attachment;/);
  assert.equal((await download.arrayBuffer()).byteLength, png.length);

  // Post-download cleanup happens on the server right before the response ends;
  // the client can see the last body byte slightly earlier because Content-Length is set.
  await waitFor(async () => {
    const count = await state.mock.query('select count(*)::int as n from public.shares where code = $1', [init.code]);
    return count[0].n === 0 && countObjectKeys(state.mock.objects) === 0;
  });
  const after = await request('GET', `/api/share/${init.code}/download?token=${token}`);
  assert.equal(after.status, 404);

  // Non-image previews are served as attachments.
  const txt = Buffer.from('plain');
  const other = await initAndUploadFile(
    { filename: 'note.txt', size: txt.length, mime: 'text/plain' },
    txt,
    'note.txt',
    'text/plain'
  );
  const o2 = await request('GET', `/api/share/${other.code}`);
  const p2 = await request('GET', `/api/share/${other.code}/download?token=${o2.body.accessToken}&preview=1`, { raw: true });
  assert.equal(p2.status, 200);
  assert.equal(p2.headers.get('content-type'), 'application/octet-stream');
  assert.match(p2.headers.get('content-disposition'), /^attachment;/);
  await p2.arrayBuffer();
  await request('DELETE', `/api/share/${other.code}`, { headers: { 'x-creator-token': other.creatorToken } });

  // burnAfterRead forces maxViews = 1 for files too.
  const burnInit = await request('POST', '/api/share/file/init', {
    body: { filename: 'burn.txt', size: 4, mime: 'text/plain', burnAfterRead: true, maxViews: 0 }
  });
  assert.equal(burnInit.status, 201);
  const burnRow = await state.mock.query('select max_views, burn_after_read from public.shares where code = $1', [burnInit.body.code]);
  assert.equal(burnRow[0].max_views, 1);
  assert.equal(burnRow[0].burn_after_read, true);
  await uploadToSignedUrl(burnInit.body.uploadUrl, Buffer.from('burn'), 'burn.txt', 'text/plain');
  await request('POST', '/api/share/file/complete', {
    body: { code: burnInit.body.code },
    headers: { 'x-creator-token': burnInit.body.creatorToken }
  });
  const burnOpen = await request('GET', `/api/share/${burnInit.body.code}`);
  assert.equal(burnOpen.status, 200);
  assert.equal(burnOpen.body.burnAfterRead, true);
  const burnDl = await request('GET', `/api/share/${burnInit.body.code}/download?token=${burnOpen.body.accessToken}`, { raw: true });
  assert.equal(burnDl.status, 200);
  assert.equal(await burnDl.text(), 'burn');
  await waitFor(() => countObjectKeys(state.mock.objects) === 0);
});

test('file validation, blocked extensions, unsafe names and MIME types', async () => {
  let res = await request('POST', '/api/share/file/init', { body: { size: 10 } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'File name is required.');

  for (const name of ['virus.exe', 'run.BAT', 'installer.msi', 'script.sh', 'dir\\evil.cmd', 'lib.dll']) {
    res = await request('POST', '/api/share/file/init', {
      body: { filename: name, size: 10, mime: 'application/octet-stream' }
    });
    assert.equal(res.status, 400, name);
    assert.equal(res.body.error, 'This file type is not allowed.');
  }

  res = await request('POST', '/api/share/file/init', { body: { filename: 'big.bin', size: 50 * 1024 * 1024 + 1 } });
  assert.equal(res.status, 413);
  assert.equal(res.body.error, 'File is too large. Maximum size is 50 MB.');

  res = await request('POST', '/api/share/file/init', { body: { filename: 'x.bin', size: -1 } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Invalid file size.');

  res = await request('POST', '/api/share/file/init', { body: { filename: 'x.bin', size: 'abc' } });
  assert.equal(res.status, 400);
  assert.equal(res.body.error, 'Invalid file size.');

  // Path traversal and control characters are stripped from the display name.
  const traversal = await request('POST', '/api/share/file/init', {
    body: { filename: '../../etc/passwd\u0000.txt', size: 5, mime: 'text/html; charset=utf-8' }
  });
  assert.equal(traversal.status, 201);
  const rows = await state.mock.query('select original_name, mime, stored_name from public.shares where code = $1', [traversal.body.code]);
  assert.equal(rows[0].original_name, 'passwd.txt');
  assert.equal(rows[0].mime, 'application/octet-stream');
  assert.ok(rows[0].stored_name.startsWith(`${traversal.body.code}/`));

  // HTML uploads are always delivered as attachments with a safe content type.
  const html = Buffer.from('<script>alert(1)</script>');
  const init = await initAndUploadFile(
    { filename: 'page.html', size: html.length, mime: 'text/html' },
    html,
    'page.html',
    'text/html'
  );
  const opened = await request('GET', `/api/share/${init.code}`);
  assert.equal(opened.body.file.mime, 'text/html');
  const dl = await request('GET', `/api/share/${init.code}/download?token=${opened.body.accessToken}`, { raw: true });
  assert.equal(dl.headers.get('content-type'), 'application/octet-stream');
  assert.match(dl.headers.get('content-disposition'), /^attachment;/);
  await dl.arrayBuffer();

  const opened2 = await request('GET', `/api/share/${init.code}`);
  const pv = await request('GET', `/api/share/${init.code}/download?token=${opened2.body.accessToken}&preview=1`, { raw: true });
  assert.equal(pv.headers.get('content-type'), 'application/octet-stream');
  assert.match(pv.headers.get('content-disposition'), /^attachment;/);
  await pv.arrayBuffer();
});

test('missing files and oversized or stale uploads are handled safely', async () => {
  // File disappears from storage between complete and download.
  const init = await initAndUploadFile(
    { filename: 'gone.txt', size: 5, mime: 'text/plain' },
    Buffer.from('hello'),
    'gone.txt',
    'text/plain'
  );
  const opened = await request('GET', `/api/share/${init.code}`);
  state.mock.objects.clear();
  const missing = await request('GET', `/api/share/${init.code}/download?token=${opened.body.accessToken}`);
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error, 'The shared file is no longer available.');
  const rowsAfterMissing = await state.mock.query('select count(*)::int as n from public.shares where code = $1', [init.code]);
  assert.equal(rowsAfterMissing[0].n, 0);

  // Storage object larger than 50 MB is rejected at completion and cleaned up.
  const big = await request('POST', '/api/share/file/init', { body: { filename: 'big.bin', size: 10 } });
  assert.equal(big.status, 201);
  const bigRow = (await state.mock.query('select stored_name from public.shares where code = $1', [big.body.code]))[0];
  state.mock.objects.set(`dropcode-uploads/${bigRow.stored_name}`, {
    buffer: Buffer.alloc(0),
    contentType: 'application/octet-stream',
    size: 50 * 1024 * 1024 + 1
  });
  const completeBig = await request('POST', '/api/share/file/complete', {
    body: { code: big.body.code },
    headers: { 'x-creator-token': big.body.creatorToken }
  });
  assert.equal(completeBig.status, 413);
  assert.equal(completeBig.body.error, 'File is too large. Maximum size is 50 MB.');
  assert.equal(countObjectKeys(state.mock.objects), 0);
  const bigRows = await state.mock.query('select count(*)::int as n from public.shares where code = $1', [big.body.code]);
  assert.equal(bigRows[0].n, 0);

  // Pending uploads expire after 2 hours.
  const stale = await request('POST', '/api/share/file/init', {
    body: { filename: 'stale.txt', size: 5, mime: 'text/plain' }
  });
  await state.mock.query(
    "update public.shares set created_at = now() - interval '3 hours', expires_at = now() - interval '1 hour' where code = $1",
    [stale.body.code]
  );
  const completeStale = await request('POST', '/api/share/file/complete', {
    body: { code: stale.body.code },
    headers: { 'x-creator-token': stale.body.creatorToken }
  });
  assert.equal(completeStale.status, 404);
  assert.equal(completeStale.body.error, 'This share has expired.');
});

// ---------------------------------------------------------------------------
// Rate limiting
// ---------------------------------------------------------------------------

test('open and unlock attempts are rate limited per IP', async () => {
  const ip = '203.0.113.77';
  for (let i = 0; i < 30; i += 1) {
    const res = await request('GET', '/api/share/ZZZZ', { headers: { 'x-forwarded-for': ip } });
    assert.equal(res.status, 404);
  }

  const blocked = await request('GET', '/api/share/ZZZZ', { headers: { 'x-forwarded-for': ip } });
  assert.equal(blocked.status, 429);
  assert.equal(blocked.body.error, 'Too many attempts. Please wait a minute and try again.');
  const retryAfter = Number(blocked.headers.get('retry-after'));
  assert.ok(Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 60);

  // Other IPs are unaffected.
  const other = await request('GET', '/api/share/ZZZZ', { headers: { 'x-forwarded-for': '203.0.113.78' } });
  assert.equal(other.status, 404);

  // Unlock shares the same per-IP bucket.
  const text = await request('POST', '/api/share/text', { body: { text: 'x', password: 'pass' } });
  const unlockBlocked = await request('POST', `/api/share/${text.body.code}/unlock`, {
    body: { password: 'pass' },
    headers: { 'x-forwarded-for': ip }
  });
  assert.equal(unlockBlocked.status, 429);
});

// ---------------------------------------------------------------------------
// Cleanup
// ---------------------------------------------------------------------------

test('cron cleanup deletes expired, blocked and abandoned shares, objects and old rate limits', async () => {
  const valid = await request('POST', '/api/share/text', { body: { text: 'stay' } });

  const expiredText = await request('POST', '/api/share/text', { body: { text: 'expired' } });
  await state.mock.query(
    "update public.shares set expires_at = now() - interval '1 minute' where code = $1",
    [expiredText.body.code]
  );

  const expiredFile = await initAndUploadFile(
    { filename: 'old.txt', size: 3, mime: 'text/plain' },
    Buffer.from('old'),
    'old.txt',
    'text/plain'
  );
  await state.mock.query(
    "update public.shares set expires_at = now() - interval '1 minute' where code = $1",
    [expiredFile.code]
  );

  // Abandoned pending upload: uploaded to storage, never completed, older than 2h.
  const pendingOld = await request('POST', '/api/share/file/init', {
    body: { filename: 'pending.txt', size: 3, mime: 'text/plain' }
  });
  assert.equal(pendingOld.status, 201);
  await uploadToSignedUrl(pendingOld.body.uploadUrl, Buffer.from('pen'), 'pending.txt', 'text/plain');
  await state.mock.query(
    "update public.shares set created_at = now() - interval '3 hours', expires_at = now() - interval '1 hour' where code = $1",
    [pendingOld.body.code]
  );

  // Recent pending upload must survive.
  const pendingNew = await request('POST', '/api/share/file/init', {
    body: { filename: 'new.txt', size: 3, mime: 'text/plain' }
  });
  assert.equal(pendingNew.status, 201);

  async function makeBlockedFile() {
    const init = await initAndUploadFile(
      { filename: 'blk.txt', size: 3, mime: 'text/plain', maxViews: 1 },
      Buffer.from('blk'),
      'blk.txt',
      'text/plain'
    );
    const opened = await request('GET', `/api/share/${init.code}`);
    assert.equal(opened.status, 200);
    return init.code;
  }

  const blockedOld = await makeBlockedFile();
  await state.mock.query(
    "update public.shares set blocked_at = now() - interval '11 minutes' where code = $1",
    [blockedOld]
  );
  const blockedRecent = await makeBlockedFile();
  const blockedRecentRow = (await state.mock.query('select stored_name from public.shares where code = $1', [blockedRecent]))[0];

  await state.mock.query(
    "insert into public.rate_limits (key, window_start, count) values ('open:old', now() - interval '2 hours', 5), ('open:new', now(), 5)"
  );

  // Objects present: expiredFile + pendingOld + blockedOld + blockedRecent.
  assert.equal(countObjectKeys(state.mock.objects), 4);

  const unauthorized = await request('GET', '/api/cron/cleanup');
  assert.equal(unauthorized.status, 401);
  const wrongSecret = await request('GET', '/api/cron/cleanup', { headers: { authorization: 'Bearer nope' } });
  assert.equal(wrongSecret.status, 401);

  const result = await request('GET', '/api/cron/cleanup', {
    headers: { authorization: 'Bearer test-cron-secret' }
  });
  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  assert.equal(result.body.failed, 0);
  assert.equal(result.body.deletedShares, 4);
  assert.equal(result.body.removedFiles, 3);

  const remainingRows = await state.mock.query('select code from public.shares order by code');
  const remainingCodes = remainingRows.map((row) => row.code).sort();
  assert.deepEqual(
    remainingCodes,
    [valid.body.code, pendingNew.body.code, blockedRecent].sort()
  );
  assert.equal(countObjectKeys(state.mock.objects), 1);
  assert.ok(state.mock.objects.has(`dropcode-uploads/${blockedRecentRow.stored_name}`));

  const rateRows = await state.mock.query('select key from public.rate_limits order by key');
  const rateKeys = rateRows.map((row) => row.key);
  assert.ok(rateKeys.includes('open:new'));
  assert.ok(!rateKeys.includes('open:old'));

  const openValid = await request('GET', `/api/share/${valid.body.code}`);
  assert.equal(openValid.status, 200);
});

test('lazy cleanup runs before API requests on a fresh instance', async () => {
  const created = await request('POST', '/api/share/text', { body: { text: 'lazy' } });
  await state.mock.query(
    "update public.shares set expires_at = now() - interval '1 minute' where code = $1",
    [created.body.code]
  );

  const { createApp } = require('../src/app');
  const freshApp = createApp({
    config: {
      port: 0,
      supabaseUrl: state.mock.url,
      supabaseKey: state.mock.serviceKey,
      bucket: state.mock.bucket,
      cronSecret: 'test-cron-secret',
      configured: true,
      configError: null
    }
  });
  const freshServer = await new Promise((resolve) => {
    const srv = freshApp.listen(0, '127.0.0.1', () => resolve(srv));
  });
  try {
    const response = await fetch(`http://127.0.0.1:${freshServer.address().port}/api/health`);
    assert.equal(response.status, 200);
    await response.json();
    const rows = await state.mock.query('select count(*)::int as n from public.shares where code = $1', [created.body.code]);
    assert.equal(rows[0].n, 0);
  } finally {
    await new Promise((resolve) => freshServer.close(resolve));
  }
});

test('unconfigured app returns 503 for the API but still serves the UI', async () => {
  const { createApp } = require('../src/app');
  const unconfigured = createApp({
    config: {
      configured: false,
      configError: 'DropCode is not configured: SUPABASE_URL is missing or is not a valid http(s) URL. See README.md for setup.'
    }
  });
  const srv = await new Promise((resolve) => {
    const server = unconfigured.listen(0, '127.0.0.1', () => resolve(server));
  });
  try {
    const base = `http://127.0.0.1:${srv.address().port}`;
    const health = await fetch(`${base}/api/health`);
    assert.equal(health.status, 503);
    const body = await health.json();
    assert.match(body.error, /not configured/);
    assert.match(body.error, /SUPABASE_URL/);

    const home = await fetch(`${base}/`);
    assert.equal(home.status, 200);
    assert.match(await home.text(), /id="shareBtn"/);
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});
