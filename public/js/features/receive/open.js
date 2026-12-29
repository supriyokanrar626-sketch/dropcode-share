import { $ } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { setButtonLoading } from '../../shared/format.js';
import { requestShare } from '../../shared/api.js';
import { codeBoxes, readCode, fillCode } from './codeInput.js';
import { passwordForm, unlockPasswordInput, unlockBtn, pendingCode, hidePasswordForm, showPasswordForm, shakePasswordForm } from './password.js';
import { handleOpenedShare } from './viewer.js';

const openBtn = $('#openBtn');

let openInFlight = false;

async function openShare(prefillCode) {
  if (openInFlight) return;
  if (prefillCode) fillCode(prefillCode);

  const code = readCode();
  if (code.length !== codeBoxes.length) {
    if (pendingCode) hidePasswordForm();
    showToast('Enter all 4 characters of the code first.', 'error');
    const firstEmpty = codeBoxes.find((box) => !box.value) || codeBoxes[0];
    firstEmpty.focus();
    return;
  }

  if (pendingCode && pendingCode !== code) hidePasswordForm();

  openInFlight = true;
  setButtonLoading(openBtn, true, 'Fetching…');

  try {
    const response = await requestShare(encodeURIComponent(code), {
      headers: { Accept: 'application/json' }
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      if (pendingCode === code) hidePasswordForm();
      showToast(data.error || 'Could not fetch that share. Check the code and try again.', 'error');
      return;
    }

    if (data.passwordRequired) {
      showPasswordForm(code, data.type);
      showToast(`Code ${code} is password protected.`, 'info');
      return;
    }

    hidePasswordForm();
    handleOpenedShare(code, data);
  } catch (err) {
    showToast('Network error. Could not fetch the share. Please try again.', 'error');
  } finally {
    openInFlight = false;
    setButtonLoading(openBtn, false);
  }
}

openBtn.addEventListener('click', () => openShare());

if (passwordForm) {
  passwordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (openInFlight) return;

    const code = pendingCode || readCode();
    const password = unlockPasswordInput.value;

    if (code.length !== codeBoxes.length) {
      showToast('Enter all 4 characters of the code first.', 'error');
      return;
    }
    if (!password) {
      showToast('Enter the share password to unlock it.', 'error');
      unlockPasswordInput.focus();
      return;
    }

    openInFlight = true;
    setButtonLoading(unlockBtn, true, 'Unlocking…');

    try {
      const response = await requestShare(`${encodeURIComponent(code)}/unlock`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ password })
      });
      const data = await response.json().catch(() => ({}));

      if (!response.ok) {
        if (response.status === 401) {
          shakePasswordForm();
          showToast(data.error || 'Incorrect password. Try again.', 'error');
          unlockPasswordInput.focus();
          unlockPasswordInput.select();
          return;
        }
        if (response.status === 404) {
          hidePasswordForm();
        }
        showToast(data.error || 'Could not unlock that share.', 'error');
        return;
      }

      hidePasswordForm();
      handleOpenedShare(code, data);
    } catch (err) {
      showToast('Network error. Could not unlock the share. Please try again.', 'error');
    } finally {
      openInFlight = false;
      setButtonLoading(unlockBtn, false);
    }
  });
}

export { openShare };
