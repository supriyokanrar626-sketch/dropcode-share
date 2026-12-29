const fs = require('fs');
const path = require('path');
const { DATA_FILE, UPLOAD_DIR } = require('../config');

const db = { shares: {} };

function sleepSync(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

// Write to a temp file, then rename over data.json. On Windows an antivirus or
// indexer can briefly lock the target, so retry rename a few times.
function saveData() {
  const tmpFile = `${DATA_FILE}.${process.pid}.tmp`;
  const payload = JSON.stringify(db, null, 2);
  let lastError = null;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    try {
      fs.writeFileSync(tmpFile, payload);
      fs.renameSync(tmpFile, DATA_FILE);
      return;
    } catch (err) {
      lastError = err;
      if (err.code !== 'EPERM' && err.code !== 'EACCES' && err.code !== 'EBUSY') break;
      sleepSync(25 * (attempt + 1));
    }
  }

  try {
    if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
  } catch (err) {
    // Ignore cleanup errors; data.json is still the previous valid file.
  }
  throw lastError;
}

function loadData() {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });

  if (!fs.existsSync(DATA_FILE)) {
    db.shares = {};
    saveData();
    return;
  }

  try {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || typeof parsed.shares !== 'object' || parsed.shares === null) {
      throw new Error('Unexpected data.json shape');
    }
    db.shares = parsed.shares;
  } catch (err) {
    const backupFile = `${DATA_FILE}.backup-${Date.now()}`;
    fs.renameSync(DATA_FILE, backupFile);
    db.shares = {};
    saveData();
    console.warn(`data.json was unreadable (${err.message}). Moved it to ${path.basename(backupFile)} and started fresh.`);
  }
}

module.exports = { db, saveData, loadData };
