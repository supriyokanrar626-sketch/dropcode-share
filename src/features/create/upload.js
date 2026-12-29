const crypto = require('crypto');
const multer = require('multer');
const { UPLOAD_DIR, MAX_FILE_SIZE } = require('../../config');
const { HttpError } = require('../../shared/httpError');
const { fixOriginalName, isBlockedFileName } = require('./create.validate');

const upload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => cb(null, UPLOAD_DIR),
    filename: (req, file, cb) => cb(null, crypto.randomBytes(16).toString('hex'))
  }),
  limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  fileFilter: (req, file, cb) => {
    file.originalname = fixOriginalName(file.originalname);
    if (isBlockedFileName(file.originalname)) {
      return cb(new HttpError(400, 'This file type is not allowed.'));
    }
    return cb(null, true);
  }
});

module.exports = { upload };
