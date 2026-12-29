const fs = require('fs');
const path = require('path');
const { UPLOAD_DIR } = require('../config');

function removeStoredFile(storedName) {
  if (!storedName) return;
  try {
    fs.unlinkSync(path.join(UPLOAD_DIR, path.basename(storedName)));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('Could not remove stored file:', err.message);
  }
}

module.exports = { removeStoredFile };
