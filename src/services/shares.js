'use strict';

const {
  MAX_TEXT_LENGTH,
  MAX_FILE_SIZE,
  ACCESS_TOKEN_TTL_MS,
  UPLOAD_PENDING_TTL_MS,
  RATE_LIMIT_MAX,
  RATE_LIMIT_WINDOW_SECONDS,
  RATE_LIMIT_RETENTION_MS
} = require('../constants');
const { HttpError } = require('../lib/errors');
const { generateCode, normalizeCode } = require('../lib/codes');
const {
  sha256,
  safeEqualHex,
  randomToken,
  hashPassword,
  verifyPassword
} = require('../lib/security');
const { parseShareOptions, parseFileUploadRequest } = require('../lib/validation');

const MAX_CODE_ATTEMPTS = 200;

function isExpired(share, now = Date.now()) {
  return new Date(share.expiresAt).getTime() <= now;
}

function hasReachedViewLimit(share) {
  return share.maxViews > 0 && share.viewCount >= share.maxViews;
}

function createShareService({ store, now = () => Date.now() }) {
  function nowIso(ms) {
    return new Date(ms).toISOString();
  }

  async function insertWithUniqueCode(buildShare) {
    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      const code = generateCode();
      try {
        return await store.insertShare(buildShare(code));
      } catch (err) {
        if (err && err.code === 'CODE_CONFLICT') continue;
        throw err;
      }
    }
    throw new HttpError(503, 'Could not allocate a share code right now. Please try again.');
  }

  // ---------------------------------------------------------------------------
  // Create shares
  // ---------------------------------------------------------------------------

  async function createTextShare(body = {}) {
    if (typeof body.text !== 'string' || body.text.length === 0 || body.text.trim().length === 0) {
      throw new HttpError(400, 'Text is required.');
    }
    if (body.text.length > MAX_TEXT_LENGTH) {
      throw new HttpError(400, `Text is too long. Maximum is ${MAX_TEXT_LENGTH} characters.`);
    }

    const options = parseShareOptions(body);
    const passwordFields = options.password ? hashPassword(options.password) : {};
    const creatorToken = randomToken(32);
    const createdMs = now();

    const share = await insertWithUniqueCode((code) => ({
      code,
      type: 'text',
      createdAt: nowIso(createdMs),
      expiresAt: nowIso(createdMs + options.expiryMinutes * 60 * 1000),
      expiryMinutes: options.expiryMinutes,
      maxViews: options.maxViews,
      burnAfterRead: options.burnAfterRead,
      viewCount: 0,
      blocked: false,
      uploaded: true,
      text: body.text,
      passwordSalt: passwordFields.passwordSalt || null,
      passwordHash: passwordFields.passwordHash || null,
      creatorTokenHash: sha256(creatorToken),
      accessTokens: []
    }));

    return { code: share.code, expiresAt: share.expiresAt, creatorToken };
  }

  // Step 1 of a file share: reserve a code and return a signed upload URL.
  // The browser uploads the file directly to Supabase Storage (Vercel functions
  // cannot receive request bodies larger than ~4.5 MB).
  async function initFileUpload(body = {}) {
    const { filename, size, mime, options } = parseFileUploadRequest(body);
    const passwordFields = options.password ? hashPassword(options.password) : {};
    const creatorToken = randomToken(32);
    const createdMs = now();
    // Pending uploads expire after 2 hours. The real share expiry starts on completion.
    const pendingExpiresAt = nowIso(createdMs + UPLOAD_PENDING_TTL_MS);

    for (let attempt = 0; attempt < MAX_CODE_ATTEMPTS; attempt += 1) {
      const code = generateCode();
      const storedName = `${code}/${randomToken(16)}`;
      const uploadUrl = await store.createSignedUploadUrl(storedName);
      if (!uploadUrl) throw new Error('Could not create a signed upload URL.');

      try {
        const share = await store.insertShare({
          code,
          type: 'file',
          createdAt: nowIso(createdMs),
          expiresAt: pendingExpiresAt,
          expiryMinutes: options.expiryMinutes,
          maxViews: options.maxViews,
          burnAfterRead: options.burnAfterRead,
          viewCount: 0,
          blocked: false,
          uploaded: false,
          originalName: filename,
          storedName,
          mime,
          size,
          passwordSalt: passwordFields.passwordSalt || null,
          passwordHash: passwordFields.passwordHash || null,
          creatorTokenHash: sha256(creatorToken),
          accessTokens: []
        });
        return { code: share.code, expiresAt: share.expiresAt, creatorToken, uploadUrl };
      } catch (err) {
        // A code collision only wastes a signed URL; nothing was uploaded yet.
        if (err && err.code === 'CODE_CONFLICT') continue;
        throw err;
      }
    }
    throw new HttpError(503, 'Could not allocate a share code right now. Please try again.');
  }

  // Step 3 of a file share: verify the creator and the uploaded object, then start the expiry clock.
  async function completeFileUpload({ code: rawCode, creatorToken }) {
    const code = normalizeCode(rawCode);
    const share = await store.getShare(code);
    if (!share || share.type !== 'file') throw new HttpError(404, 'No share found for that code.');
    if (typeof creatorToken !== 'string' || !creatorToken || !safeEqualHex(sha256(creatorToken), share.creatorTokenHash)) {
      throw new HttpError(403, 'You are not allowed to complete this upload.');
    }

    const currentMs = now();
    if (isExpired(share, currentMs)) throw new HttpError(404, 'This share has expired.');
    if (share.uploaded) return { code: share.code, expiresAt: share.expiresAt };

    const uploaded = await store.inspectUpload(share.storedName);
    if (!uploaded.exists) {
      throw new HttpError(400, 'The file upload has not completed yet. Please try again.');
    }
    if (uploaded.size !== null && uploaded.size > MAX_FILE_SIZE) {
      try {
        await store.removeFile(share.storedName);
      } catch (err) {
        console.error('Could not remove oversized upload:', err.message);
      }
      try {
        await store.deleteShareRow(share.code);
      } catch (err) {
        console.error('Could not remove oversized pending share:', err.message);
      }
      throw new HttpError(413, 'File is too large. Maximum size is 50 MB.');
    }

    const expiresAt = nowIso(currentMs + share.expiryMinutes * 60 * 1000);
    const patch = {
      uploaded: true,
      createdAt: nowIso(currentMs),
      expiresAt
    };
    if (uploaded.size !== null) patch.size = uploaded.size;

    const updated = await store.updateShare(share.code, patch);
    if (!updated) throw new HttpError(404, 'No share found for that code.');
    return { code: updated.code, expiresAt: updated.expiresAt };
  }

  // ---------------------------------------------------------------------------
  // Open / unlock shares
  // ---------------------------------------------------------------------------

  async function findOpenableShare(rawCode) {
    const code = normalizeCode(rawCode);
    const share = await store.getShare(code);
    if (!share) throw new HttpError(404, 'No share found for that code.');
    if (isExpired(share, now())) throw new HttpError(404, 'This share has expired.');
    if (share.type === 'file' && !share.uploaded) throw new HttpError(404, 'No share found for that code.');
    if (share.type === 'file' && (share.blocked || hasReachedViewLimit(share))) {
      throw new HttpError(404, 'This share has expired or reached its view limit.');
    }
    if (share.type === 'text' && hasReachedViewLimit(share)) {
      throw new HttpError(404, 'This share has expired or reached its view limit.');
    }
    return share;
  }

  // Atomically counts a view (and stores the file access token / removes burnt text) in Postgres.
  async function consumeOpen(share) {
    let accessToken = null;
    let accessTokenHash = null;
    let accessTokenExpiresAt = null;

    if (share.type === 'file') {
      accessToken = randomToken(32);
      accessTokenHash = sha256(accessToken);
      accessTokenExpiresAt = nowIso(now() + ACCESS_TOKEN_TTL_MS);
    }

    const result = await store.openShare(share.code, accessTokenHash, accessTokenExpiresAt);
    if (!result || typeof result !== 'object') throw new Error('Unexpected open_share response.');
    if (result.status === 'not_found') throw new HttpError(404, 'No share found for that code.');
    if (result.status === 'expired') throw new HttpError(404, 'This share has expired.');
    if (result.status === 'blocked') throw new HttpError(404, 'This share has expired or reached its view limit.');
    if (result.status !== 'ok') throw new Error(`Unexpected open_share status: ${String(result.status)}`);

    return {
      code: result.code,
      type: result.type,
      text: result.type === 'text' ? result.text : null,
      file: result.type === 'file'
        ? { name: result.fileName, size: Number(result.fileSize), mime: result.fileMime }
        : null,
      accessToken: result.type === 'file' ? accessToken : null,
      viewCount: Number(result.viewCount),
      maxViews: Number(result.maxViews),
      burnAfterRead: Boolean(result.burnAfterRead),
      expiresAt: result.expiresAt
    };
  }

  async function unlockShare(rawCode, password) {
    const share = await findOpenableShare(rawCode);
    if (!share.passwordHash) throw new HttpError(400, 'This share does not need a password.');
    if (typeof password !== 'string' || password.length === 0) {
      throw new HttpError(400, 'Password is required.');
    }
    if (!verifyPassword(password, share)) {
      throw new HttpError(401, 'Incorrect password.');
    }
    return consumeOpen(share);
  }

  // ---------------------------------------------------------------------------
  // Downloads and deletions
  // ---------------------------------------------------------------------------

  async function authorizeDownload(rawCode, token) {
    const code = normalizeCode(rawCode);
    const share = await store.getShare(code);
    if (!share) throw new HttpError(404, 'No share found for that code.');
    if (isExpired(share, now())) throw new HttpError(404, 'This share has expired.');
    if (share.type !== 'file' || !share.storedName || !share.uploaded) {
      throw new HttpError(404, 'No file found for that code.');
    }

    const currentMs = now();
    const tokenHash = typeof token === 'string' && token ? sha256(token) : '';
    const tokenValid = Boolean(tokenHash) && share.accessTokens.some((entry) => (
      new Date(entry.expiresAt).getTime() > currentMs && safeEqualHex(entry.tokenHash, tokenHash)
    ));
    if (!tokenValid) throw new HttpError(403, 'Download token is missing, invalid or expired.');
    return share;
  }

  function openFileStream(share) {
    return store.downloadFile(share.storedName);
  }

  async function discardMissingFile(share) {
    try {
      if (share.storedName) await store.removeFile(share.storedName);
    } catch (err) {
      console.error(`Could not remove missing file for share ${share.code}:`, err.message);
    }
    try {
      await store.deleteShareRow(share.code);
    } catch (err) {
      console.error(`Could not delete share ${share.code} with missing file:`, err.message);
    }
  }

  // A share whose file limit was reached is removed after a real download (not a preview).
  async function finishDownload(share, { preview = false } = {}) {
    if (!preview && hasReachedViewLimit(share)) {
      await removeShareRecord(share);
    }
  }

  async function removeShareRecord(share) {
    if (share.type === 'file' && share.storedName) {
      await store.removeFile(share.storedName);
    }
    await store.deleteShareRow(share.code);
  }

  async function deleteShare(rawCode, creatorToken) {
    const code = normalizeCode(rawCode);
    const share = await store.getShare(code);
    if (!share) throw new HttpError(404, 'No share found for that code.');
    if (isExpired(share, now())) throw new HttpError(404, 'This share has expired.');
    if (typeof creatorToken !== 'string' || !creatorToken || !safeEqualHex(sha256(creatorToken), share.creatorTokenHash)) {
      throw new HttpError(403, 'You are not allowed to delete this share.');
    }
    await removeShareRecord(share);
  }

  // ---------------------------------------------------------------------------
  // Rate limiting and cleanup
  // ---------------------------------------------------------------------------

  function checkOpenRateLimit(ip) {
    return store.consumeRateLimit(`open:${ip}`, RATE_LIMIT_MAX, RATE_LIMIT_WINDOW_SECONDS);
  }

  async function cleanup({ limit = 100, batches = 1 } = {}) {
    const summary = { deletedShares: 0, removedFiles: 0, failed: 0 };

    for (let batch = 0; batch < batches; batch += 1) {
      const candidates = await store.cleanupCandidates(limit);
      if (!candidates.length) break;

      let deletedThisBatch = 0;
      for (const share of candidates) {
        try {
          if (share.type === 'file' && share.storedName) {
            await store.removeFile(share.storedName);
            summary.removedFiles += 1;
          }
          await store.deleteShareRow(share.code);
          summary.deletedShares += 1;
          deletedThisBatch += 1;
        } catch (err) {
          summary.failed += 1;
          console.error(`Cleanup: could not remove share ${share.code}:`, err.message);
        }
      }

      if (candidates.length < limit || deletedThisBatch === 0) break;
    }

    try {
      await store.deleteOldRateLimits(nowIso(now() - RATE_LIMIT_RETENTION_MS));
    } catch (err) {
      summary.failed += 1;
      console.error('Cleanup: could not remove old rate-limit rows:', err.message);
    }

    return summary;
  }

  return {
    createTextShare,
    initFileUpload,
    completeFileUpload,
    findOpenableShare,
    consumeOpen,
    unlockShare,
    authorizeDownload,
    openFileStream,
    discardMissingFile,
    finishDownload,
    deleteShare,
    checkOpenRateLimit,
    cleanup
  };
}

module.exports = { createShareService, isExpired, hasReachedViewLimit };
