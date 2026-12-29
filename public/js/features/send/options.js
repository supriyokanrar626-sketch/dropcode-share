import { $, $$ } from '../../shared/config.js';

const expiryChips = $$('.expiry-chip');
const viewsChips = $$('.views-chip');
const viewsGroup = $('#viewsGroup');
const viewsLockNote = $('#viewsLockNote');
const burnChip = $('.burn-chip');
const burnCheckbox = $('#burnCheckbox');
const passwordField = $('#passwordField');
const passwordInput = $('#passwordInput');
const togglePasswordBtn = $('#togglePasswordBtn');
const passwordSwitch = $('#passwordSwitch');

let viewsBeforeBurn = '0';

function setExpirySelected(minutes) {
  expiryChips.forEach((chip) => {
    const on = chip.dataset.minutes === String(minutes);
    chip.classList.toggle('selected', on);
    chip.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function setViewsSelected(views) {
  viewsChips.forEach((chip) => {
    const on = chip.dataset.views === String(views);
    chip.classList.toggle('selected', on);
    chip.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
}

function getSelectedExpiry() {
  const chip = expiryChips.find((item) => item.classList.contains('selected'));
  return chip ? Number(chip.dataset.minutes) : 60;
}

function getSelectedViews() {
  const chip = viewsChips.find((item) => item.classList.contains('selected'));
  return chip ? chip.dataset.views : '0';
}

function applyBurnLock() {
  const locked = burnCheckbox.checked;

  if (locked) {
    const current = getSelectedViews();
    if (current !== '1') viewsBeforeBurn = current;
    setViewsSelected('1');
  } else {
    setViewsSelected(viewsBeforeBurn || '0');
  }

  viewsGroup.classList.toggle('is-locked', locked);
  if (viewsLockNote) viewsLockNote.hidden = !locked;
  if (burnChip) burnChip.classList.toggle('is-on', locked);
  viewsChips.forEach((chip) => {
    chip.disabled = locked;
    if (locked) chip.setAttribute('aria-disabled', 'true');
    else chip.removeAttribute('aria-disabled');
  });
}

expiryChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    if (chip.disabled) return;
    setExpirySelected(chip.dataset.minutes);
  });
});

viewsChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    if (chip.disabled || burnCheckbox.checked) return;
    setViewsSelected(chip.dataset.views);
  });
});

burnCheckbox.addEventListener('change', applyBurnLock);

function setPasswordVisible(visible) {
  passwordInput.type = visible ? 'text' : 'password';
  togglePasswordBtn.classList.toggle('is-on', visible);
  togglePasswordBtn.setAttribute('aria-pressed', visible ? 'true' : 'false');
  togglePasswordBtn.setAttribute('aria-label', visible ? 'Hide password' : 'Show password');
  togglePasswordBtn.title = visible ? 'Hide password' : 'Show password';
}

function setPasswordEnabled(on, focusInput) {
  passwordField.classList.toggle('is-on', Boolean(on));
  passwordSwitch.setAttribute('aria-checked', on ? 'true' : 'false');
  if (!on) {
    passwordInput.value = '';
    setPasswordVisible(false);
  }
  if (on && focusInput) passwordInput.focus();
}

togglePasswordBtn.addEventListener('click', () => {
  setPasswordVisible(passwordInput.type === 'password');
});

passwordSwitch.addEventListener('click', () => {
  const on = !passwordField.classList.contains('is-on');
  setPasswordEnabled(on, on);
});

passwordInput.addEventListener('input', () => {
  const hasValue = passwordInput.value.length > 0;
  passwordField.classList.toggle('is-on', hasValue);
  passwordSwitch.setAttribute('aria-checked', hasValue ? 'true' : 'false');
  if (!hasValue) setPasswordVisible(false);
});

passwordInput.addEventListener('blur', () => {
  if (!passwordInput.value) {
    passwordField.classList.remove('is-on');
    passwordSwitch.setAttribute('aria-checked', 'false');
  }
});

function resetOptions() {
  setPasswordEnabled(false, false);
  burnCheckbox.checked = false;
  viewsBeforeBurn = '0';
  setViewsSelected('0');
  applyBurnLock();
  setExpirySelected('60');
}

export { burnCheckbox, passwordField, passwordInput, getSelectedExpiry, getSelectedViews, setPasswordEnabled, resetOptions };
