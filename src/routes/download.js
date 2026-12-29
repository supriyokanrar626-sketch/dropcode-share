'use strict';

const express = require('express');
const { Readable } = require('stream');
const { asyncHandler, HttpError } = require('../lib/errors');
const { INLINE_IMAGE_TYPES } = require('../constants');

function buildDownloadHeaders(share, inlineImage) {
  const name = String(share.originalName || '');
  const dot = name.lastIndexOf('.');
  let extension = dot > 0 ? name.slice(dot) : '';
  extension = extension.replace(/[^A-Za-z0-9.]/g, '');
  const fallbackName = `dropcode-${share.code}${extension}`;
  const originalName = name || 'file';

  return {
    'Content-Type': inlineImage ? share.mime : 'application/octet-stream',
    'Content-Disposition': `${inlineImage ? 'inline' : 'attachment'}; filename="${fallbackName}"; filename*=UTF-8''${encodeURIComponent(originalName)}`,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  };
}

function createDownloadRouter({ service }) {
  const router = express.Router();

  router.get('/share/:code/download', asyncHandler(async (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const preview = req.query.preview === '1';
    const share = await service.authorizeDownload(req.params.code, token);

    const upstream = await service.openFileStream(share);
    if (!upstream || !upstream.body) {
      await service.discardMissingFile(share);
      throw new HttpError(404, 'The shared file is no longer available.');
    }

    const headers = buildDownloadHeaders(share, preview && INLINE_IMAGE_TYPES.has(share.mime));
    const upstreamLength = upstream.headers && typeof upstream.headers.get === 'function'
      ? upstream.headers.get('content-length')
      : null;
    if (upstreamLength) headers['Content-Length'] = upstreamLength;

    for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
    res.status(200);

    // Stream the file instead of buffering it in memory (Vercel responses over
    // 4.5 MB must be streamed). Deletion for maxed-out shares happens only after
    // the full body was written, and before res.end(), so serverless instances
    // stay alive until cleanup finishes.
    const source = Readable.fromWeb(upstream.body);
    let clientGone = false;
    const onClose = () => {
      if (!res.writableEnded) {
        clientGone = true;
        source.destroy();
      }
    };
    res.on('close', onClose);

    try {
      for await (const chunk of source) {
        if (res.destroyed) {
          clientGone = true;
          break;
        }
        if (!res.write(chunk)) {
          await new Promise((resolve) => {
            const done = () => {
              res.off('drain', done);
              res.off('close', done);
              resolve();
            };
            res.once('drain', done);
            res.once('close', done);
          });
        }
        if (res.destroyed) {
          clientGone = true;
          break;
        }
      }
    } catch (err) {
      source.destroy();
      if (!res.headersSent) {
        for (const name of [...Object.keys(headers), 'Content-Length']) res.removeHeader(name);
        throw err;
      }
      res.destroy();
      return;
    } finally {
      res.off('close', onClose);
    }

    if (clientGone) return;

    try {
      await service.finishDownload(share, { preview });
    } catch (err) {
      // The file was delivered; a failed cleanup is retried by the expiry sweeper.
      console.error(`Could not finish download cleanup for share ${share.code}:`, err.message);
    }
    res.end();
  }));

  return router;
}

module.exports = { createDownloadRouter };
