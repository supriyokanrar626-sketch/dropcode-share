import { STORAGE_KEY, RECENT_KEY, $$ } from './shared/config.js';
import { showToast } from './shared/toast.js';
import { sanitizeCodePart } from './shared/format.js';
import { drawQr } from './shared/qr.js';
import { sampleQrCanvas, sampleLink, updateSuccessCountdown, resetSendForm } from './features/send/success.js';
import { fillCode } from './features/receive/codeInput.js';
import { hidePasswordForm } from './features/receive/password.js';
import { openShare } from './features/receive/open.js';
import { updateReceivedCountdown } from './features/receive/viewer.js';
import { mySharesList, clearBusy, myShares, addMyShare, syncMyShareViews, refreshMyShares } from './features/history/myShares.js';
import { addRecentCode, refreshRecentLabels, refreshRecentCodes } from './features/history/recentCodes.js';

import './features/send/submit.js';
document.addEventListener('share-created', ({ detail }) => addMyShare(detail));
document.addEventListener('share-opened', ({ detail }) => {
  syncMyShareViews(detail.code, detail.data);
  addRecentCode(detail.code);
  const saved = myShares.find(item => item.code === detail.code);
  if (saved?.type === 'text') detail.savedName = saved.name;
});
document.addEventListener('recent-selected', ({ detail }) => {
  hidePasswordForm();
  openShare(detail);
});

const INFO_MESSAGES = {
  api: 'DropCode API: POST /api/share/text or /api/share/file creates a share, GET /api/share/:code opens it, POST /api/share/:code/unlock opens protected shares, and DELETE /api/share/:code removes your share. See README.md for the full reference.',
  github: 'DropCode uses Node.js, Express, vanilla JavaScript and Tailwind CSS. Run npm start to build the styles and start the server.',
  privacy: 'No accounts, no cookies, no tracking. My Shares and recent codes stay only in this browser, and uploaded files are deleted once a share expires, runs out of views, or is removed.',
  terms: 'DropCode is meant for quick, casual handoffs. Do not share malware or anything illegal. Shares expire automatically and you can delete your own shares anytime.'
};

$$('[data-info]').forEach((button) => {
  button.addEventListener('click', () => {
    const key = button.dataset.info;
    showToast(INFO_MESSAGES[key] || 'DropCode — share anything with just 4 characters.', 'info');
  });
});

window.addEventListener('storage', (event) => {
  if (event.key === null || event.key === STORAGE_KEY) {
    refreshMyShares();
  }
  if (event.key === null || event.key === RECENT_KEY) {
    refreshRecentCodes();
  }
});

let clockTicks = 0;

function tick() {
  updateSuccessCountdown();
  updateReceivedCountdown();

  clockTicks += 1;
  if (clockTicks % 10 === 0) refreshRecentLabels();
  if (clockTicks % 30 === 0 && !clearBusy && !mySharesList.querySelector('button:disabled')) {
    refreshMyShares();
  }
}

const SAMPLE_CODE = 'K7QX';

function initFromUrl() {
  let code = '';
  try {
    const params = new URLSearchParams(window.location.search);
    code = sanitizeCodePart(params.get('code') || '').slice(0, 4);
  } catch (err) {
    code = '';
  }
  if (code.length < 4) return;
  hidePasswordForm();
  fillCode(code);
  openShare();
}

// Initial paint
refreshMyShares();
refreshRecentCodes();

const sampleUrl = `${window.location.origin}/?code=${SAMPLE_CODE}`;
if (sampleLink) sampleLink.textContent = sampleUrl;
drawQr(sampleQrCanvas, sampleUrl);

resetSendForm();

window.setInterval(tick, 1000);
initFromUrl();
