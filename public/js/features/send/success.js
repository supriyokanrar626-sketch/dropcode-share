import { $, scrollBehavior } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { copyText } from '../../shared/clipboard.js';
import { formatCountdown } from '../../shared/format.js';
import { drawQr } from '../../shared/qr.js';
import { sendCard, sendText, shareNameInput, shareNames, setActiveTab, updateEditorGutter } from './editor.js';
import { clearSelectedFile } from './filePicker.js';
import { resetOptions } from './options.js';

const afterEmpty = $('#afterEmpty');
const afterNote = $('#afterNote');

// Success panel
const successPanel = $('#successPanel');
const successCode = $('#successCode');
const successCountdown = $('#successCountdown');
const expiryBar = $('#expiryBar');
const expiryBarFill = $('#expiryBarFill');
const qrCanvas = $('#qrCanvas');
const sampleQrCanvas = $('#sampleQrCanvas');
const sampleLink = $('#sampleLink');
const shareLink = $('#shareLink');
const copyCodeBtn = $('#copyCodeBtn');
const copyCodeIconBtn = $('#copyCodeIconBtn');
const copyLinkBtn = $('#copyLinkBtn');
const shareAnotherBtn = $('#shareAnotherBtn');

let lastShare = null;

function updateSuccessCountdown() {
  if (!lastShare) return;
  const remaining = new Date(lastShare.expiresAt).getTime() - Date.now();
  const total = lastShare.totalMs || 60000;
  const pct = Math.max(0, Math.min(100, (remaining / total) * 100));
  const expired = remaining <= 0;
  successCountdown.textContent = expired ? 'Expired' : `Expires in ${formatCountdown(remaining)}`;
  expiryBarFill.style.width = `${pct}%`;
  expiryBar.setAttribute('aria-valuenow', String(Math.round(pct)));
  successPanel.classList.toggle('is-expired', expired);
}

function showSuccess(code, expiresAt, expiryMinutes, meta) {
  const link = `${window.location.origin}/?code=${encodeURIComponent(code)}`;
  const totalMs = Math.max(1000, Number(expiryMinutes) * 60000);
  lastShare = {
    code,
    link,
    expiresAt,
    totalMs,
    burnAfterRead: Boolean(meta && meta.burnAfterRead)
  };

  successCode.textContent = '';
  code.split('').forEach((char) => {
    const tile = document.createElement('span');
    tile.className = 'code-tile';
    tile.textContent = char;
    successCode.appendChild(tile);
  });

  shareLink.value = link;
  afterNote.textContent = lastShare.burnAfterRead
    ? 'Anyone with this code can open it once — after that, it is gone for good.'
    : 'Anyone with this code can view it until it expires.';

  afterEmpty.hidden = true;
  successPanel.hidden = false;
  drawQr(qrCanvas, link);
  updateSuccessCountdown();

  if (typeof successPanel.scrollIntoView === 'function') {
    successPanel.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }
}

function resetSendForm() {
  sendText.value = '';
  sendText.scrollTop = 0;
  updateEditorGutter();
  clearSelectedFile();
  Object.keys(shareNames).forEach((key) => { shareNames[key] = ''; });
  if (shareNameInput) shareNameInput.value = '';

  resetOptions();
  setActiveTab('text');
}

shareAnotherBtn.addEventListener('click', () => {
  lastShare = null;
  successPanel.hidden = true;
  afterEmpty.hidden = false;
  resetSendForm();
  sendText.focus({ preventScroll: true });
  if (sendCard && typeof sendCard.scrollIntoView === 'function') {
    sendCard.scrollIntoView({ block: 'start', behavior: scrollBehavior() });
  }
});

async function copyShareCode() {
  if (!lastShare) return;
  const ok = await copyText(lastShare.code);
  if (ok) showToast(`Code ${lastShare.code} copied!`, 'success');
  else showToast('Could not copy the code. Select it and copy manually.', 'error');
}

copyCodeBtn.addEventListener('click', copyShareCode);
copyCodeIconBtn.addEventListener('click', copyShareCode);

copyLinkBtn.addEventListener('click', async () => {
  if (!lastShare) return;
  const ok = await copyText(lastShare.link);
  if (ok) showToast('Share link copied!', 'success');
  else showToast('Could not copy the link. Select it and copy manually.', 'error');
});

export { showSuccess, sampleQrCanvas, sampleLink, updateSuccessCountdown, resetSendForm };
