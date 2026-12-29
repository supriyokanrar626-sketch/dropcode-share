const multer = require('multer');
const { HttpError } = require('./httpError');

function errorHandler(err, req, res, next) {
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
}

module.exports = { errorHandler };
