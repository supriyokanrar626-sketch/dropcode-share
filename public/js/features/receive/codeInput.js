import { $, $$, scrollBehavior } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { setButtonLoading, sanitizeCodePart } from '../../shared/format.js';
import { passwordForm, unlockPasswordInput, pendingCode, hidePasswordForm } from './password.js';
import { openShare } from './open.js';

const receiveCard = $('#receiveCard');
const codeBoxes = $$('.code-box');

const clearCodeBtn = $('#clearCodeBtn');
const pasteCodeBtn = $('#pasteCodeBtn');

const demoCodeBtn = $('#demoCodeBtn');
const swapBtn = $('#swapBtn');

function readCode() {
  return codeBoxes.map((box) => sanitizeCodePart(box.value).slice(-1)).join('');
}

function fillCode(code) {
  const clean = sanitizeCodePart(code).slice(0, codeBoxes.length);
  codeBoxes.forEach((box, index) => {
    box.value = clean[index] || '';
  });
}

function distributeCode(startIndex, raw) {
  const chars = sanitizeCodePart(raw);
  if (!chars) return;
  let index = startIndex;
  for (const char of chars) {
    if (index >= codeBoxes.length) break;
    codeBoxes[index].value = char;
    index += 1;
  }
  const focusIndex = Math.min(index, codeBoxes.length - 1);
  codeBoxes[focusIndex].focus();
}

codeBoxes.forEach((box, index) => {
  box.addEventListener('input', () => {
    const clean = sanitizeCodePart(box.value);
    if (!clean) {
      box.value = '';
      return;
    }
    box.value = clean.slice(0, 1);
    if (clean.length > 1) {
      distributeCode(index, clean);
      return;
    }
    if (index < codeBoxes.length - 1) {
      codeBoxes[index + 1].focus();
    }
  });

  box.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;

    if (event.key === 'Escape') {
      event.preventDefault();
      clearCodeEntry();
      return;
    }

    if (event.key === 'Enter') {
      event.preventDefault();
      if (passwordForm && !passwordForm.hidden && pendingCode === readCode()) {
        unlockPasswordInput.focus();
      } else {
        openShare();
      }
      return;
    }

    if (event.key === 'Backspace') {
      const selectedAll = box.selectionStart === 0 && box.selectionEnd === box.value.length;
      if (box.value && selectedAll) {
        event.preventDefault();
        box.value = '';
        if (index > 0) {
          codeBoxes[index - 1].focus();
          codeBoxes[index - 1].select();
        }
      } else if (!box.value && index > 0) {
        event.preventDefault();
        codeBoxes[index - 1].value = '';
        codeBoxes[index - 1].focus();
      }
      return;
    }

    if (event.key === 'ArrowLeft' && box.selectionStart === 0 && index > 0) {
      event.preventDefault();
      codeBoxes[index - 1].focus();
      codeBoxes[index - 1].select();
    } else if (event.key === 'ArrowRight' && index < codeBoxes.length - 1) {
      event.preventDefault();
      codeBoxes[index + 1].focus();
      codeBoxes[index + 1].select();
    }
  });

  box.addEventListener('paste', (event) => {
    event.preventDefault();
    const clipboard = event.clipboardData || window.clipboardData;
    const pasted = sanitizeCodePart(clipboard ? clipboard.getData('text') : '');
    if (!pasted) return;
    if (pasted.length >= codeBoxes.length) {
      fillCode(pasted.slice(0, codeBoxes.length));
      codeBoxes[codeBoxes.length - 1].focus();
    } else {
      distributeCode(index, pasted);
    }
  });

  box.addEventListener('focus', () => {
    box.select();
  });
});

function clearCodeEntry() {
  const hadCode = codeBoxes.some((box) => box.value) || Boolean(passwordForm && !passwordForm.hidden);
  hidePasswordForm();
  fillCode('');
  const firstBox = codeBoxes[0];
  if (firstBox) {
    firstBox.focus({ preventScroll: true });
    firstBox.select();
  }
  if (hadCode) showToast('Code boxes cleared — type a new 4-character code.', 'info');
}

function extractCodeFromText(raw) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return '';

  const linkMatch = /[?&]code=([A-Za-z0-9]{4})(?![A-Za-z0-9])/i.exec(text);
  if (linkMatch) return sanitizeCodePart(linkMatch[1]).slice(0, codeBoxes.length);

  const labelledMatch = /\bcode\b(?:\s+(?:is|was))?[\s:#-]*([A-Za-z0-9]{4})(?![A-Za-z0-9])/i.exec(text);
  if (labelledMatch) return sanitizeCodePart(labelledMatch[1]).slice(0, codeBoxes.length);

  const compact = sanitizeCodePart(text);
  return compact.length === codeBoxes.length ? compact : '';
}

function focusCodeBoxForManualPaste() {
  const firstBox = codeBoxes[0];
  if (!firstBox) return;
  firstBox.focus({ preventScroll: true });
  firstBox.select();
  showToast('Could not read the clipboard automatically. Paste in the code box with Ctrl+V (or long-press).', 'info');
}

let pasteInFlight = false;

async function pasteCodeFromClipboard() {
  if (pasteInFlight) return;
  if (!navigator.clipboard || typeof navigator.clipboard.readText !== 'function') {
    focusCodeBoxForManualPaste();
    return;
  }

  pasteInFlight = true;
  if (pasteCodeBtn) setButtonLoading(pasteCodeBtn, true, 'Pasting…');
  try {
    let text = '';
    try {
      text = await navigator.clipboard.readText();
    } catch (err) {
      focusCodeBoxForManualPaste();
      return;
    }

    const code = extractCodeFromText(text);
    if (!code) {
      showToast('Clipboard has no 4-character code. Copy a code or share link and try again.', 'error');
      return;
    }

    if (pendingCode && pendingCode !== code) hidePasswordForm();
    fillCode(code);
    const lastBox = codeBoxes[codeBoxes.length - 1];
    if (lastBox) {
      lastBox.focus({ preventScroll: true });
      lastBox.select();
    }
    showToast(`Pasted code ${code} — press Fetch to open it.`, 'info');
  } finally {
    pasteInFlight = false;
    if (pasteCodeBtn) setButtonLoading(pasteCodeBtn, false);
  }
}

if (clearCodeBtn) {
  clearCodeBtn.addEventListener('click', clearCodeEntry);
}

if (pasteCodeBtn) {
  pasteCodeBtn.addEventListener('click', pasteCodeFromClipboard);
}

if (demoCodeBtn) {
  demoCodeBtn.addEventListener('click', () => {
    hidePasswordForm();
    fillCode('K7QX');
    const lastBox = codeBoxes[codeBoxes.length - 1];
    if (lastBox) {
      lastBox.focus();
      lastBox.select();
    }
    showToast('K7QX is a sample code — create a share to get a live one.', 'info');
  });
}

if (swapBtn) {
  swapBtn.addEventListener('click', () => {
    const target = codeBoxes.find((box) => !box.value) || codeBoxes[codeBoxes.length - 1];
    if (!target) return;
    if (typeof receiveCard.scrollIntoView === 'function') {
      receiveCard.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
    }
    target.focus({ preventScroll: true });
    target.select();
  });
}

export { codeBoxes, readCode, fillCode };
