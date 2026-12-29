import { $, scrollBehavior } from '../../shared/config.js';
import { setButtonLoading } from '../../shared/format.js';

const passwordForm = $('#passwordForm');
const passwordPrompt = $('#passwordPrompt');
const unlockPasswordInput = $('#unlockPasswordInput');
const unlockBtn = $('#unlockBtn');

let pendingCode = null;

function hidePasswordForm() {
  if (!passwordForm) return;
  passwordForm.hidden = true;
  passwordForm.classList.remove('is-shaking');
  unlockPasswordInput.value = '';
  unlockPasswordInput.disabled = false;
  pendingCode = null;
  setButtonLoading(unlockBtn, false);
}

function showPasswordForm(code, type) {
  pendingCode = code;
  passwordPrompt.textContent = type === 'file'
    ? `Share ${code} is locked. Enter its password to download the file.`
    : `Share ${code} is locked. Enter its password to view it.`;
  passwordForm.hidden = false;
  passwordForm.classList.remove('is-shaking');
  unlockPasswordInput.disabled = false;
  unlockPasswordInput.value = '';
  if (typeof passwordForm.scrollIntoView === 'function') {
    passwordForm.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
  }
  unlockPasswordInput.focus();
}

function shakePasswordForm() {
  passwordForm.classList.remove('is-shaking');
  void passwordForm.offsetWidth;
  passwordForm.classList.add('is-shaking');
  window.setTimeout(() => passwordForm.classList.remove('is-shaking'), 520);
}

export { passwordForm, unlockPasswordInput, pendingCode, hidePasswordForm, unlockBtn, showPasswordForm, shakePasswordForm };
