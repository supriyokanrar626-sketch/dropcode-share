const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { once } = require('node:events');

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dropcode-'));
let server, base;

before(async () => {
  const config = require('../src/config');
  config.DATA_FILE = path.join(root, 'data.json');
  config.UPLOAD_DIR = path.join(root, 'uploads');
  server = require('../src/app').listen(0, '127.0.0.1');
  await once(server, 'listening');
  base = 'http://127.0.0.1:' + server.address().port + '/api/share/';
});

after(() => {
  server?.close();
  fs.rmSync(root, { recursive: true, force: true });
});

function post(route, body) {
  return fetch(base + route, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

function upload(name) {
  const body = new FormData();
  body.append('file', new Blob(['sample']), name);
  body.append('maxViews', '1');
  return fetch(base + 'file', { method: 'POST', body });
}

test('create rejects empty text, invalid options and blocked uploads', async () => {
  assert.equal((await post('text', { text: ' ' })).status, 400);
  assert.equal((await post('text', { text: 'ok', maxViews: 2 })).status, 400);
  assert.equal((await upload('bad.EXE')).status, 400);
});

test('open counts only successful unlocks and burns text', async () => {
  const response = await post('text', { text: 'hello', password: 'secret', burnAfterRead: true });
  assert.equal(response.status, 201);
  const { code } = await response.json();
  assert.match(code, /^[A-Z0-9]{4}$/);
  assert.equal((await (await fetch(base + code)).json()).passwordRequired, true);
  assert.equal((await post(code + '/unlock', { password: 'wrong' })).status, 401);
  const data = await (await post(code + '/unlock', { password: 'secret' })).json();
  assert.equal(data.text, 'hello');
  assert.equal(data.viewCount, 1);
  assert.equal((await fetch(base + code)).status, 404);
});

test('download allows preview before final download', async () => {
  const { code } = await (await upload('sample.txt')).json();
  const { accessToken } = await (await fetch(base + code)).json();
  const url = base + code + '/download?token=' + accessToken;
  assert.equal(await (await fetch(url + '&preview=1')).text(), 'sample');
  assert.equal((await fetch(base + code)).status, 404);
  assert.equal(await (await fetch(url)).text(), 'sample');
  assert.equal((await fetch(url)).status, 404);
});

test('delete requires the creator token', async () => {
  const { code, creatorToken } = await (await post('text', { text: 'ok' })).json();
  const url = base + code;
  assert.equal((await fetch(url, { method: 'DELETE' })).status, 404);
  const result = await fetch(url, { method: 'DELETE', headers: { 'x-creator-token': creatorToken } });
  assert.deepEqual(await result.json(), { ok: true });
  assert.equal((await fetch(url)).status, 404);
});


test('download and delete hide code existence', async () => {
  const { code } = await (await upload('private.txt')).json();
  for (const method of ['DELETE', 'GET']) {
    const suffix = method === 'GET' ? '/download?token=invalid' : '';
    const existing = await fetch(base + code + suffix, { method });
    const absent = await fetch(base + '0000' + suffix, { method });
    assert.equal(existing.status, 404);
    assert.equal(absent.status, 404);
    assert.equal(await existing.text(), await absent.text());
  }
});

test('rate limits apply independently to all route groups', async () => {
  const { attempts } = require('../src/shared/rateLimit');
  const { RATE_LIMIT_MAX } = require('../src/config');
  attempts.clear();
  for (const [method, route] of [['POST', 'text'], ['GET', '0000'], ['GET', '0000/download'], ['DELETE', '0000']]) {
    for (let i = 0; i <= RATE_LIMIT_MAX; i++) {
      const response = await fetch(base + route, { method });
      assert.equal(response.status, i === RATE_LIMIT_MAX ? 429 : method === 'POST' ? 400 : 404);
      await response.text();
    }
  }
});
