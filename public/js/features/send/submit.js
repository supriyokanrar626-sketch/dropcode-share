import { MAX_TEXT_LENGTH, MAX_FILE_SIZE, $, BLOCKED_EXTENSIONS } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { setButtonLoading, byteLength } from '../../shared/format.js';
import { requestShare } from '../../shared/api.js';
import { sendText, shareNameInput, activeTab, shareNames, isTextMode, currentShareName, syncEditorName, updateEditorGutter } from './editor.js';
import { dropZone, selectedFile, clearSelectedFile, focusDropTarget } from './filePicker.js';
import { burnCheckbox, passwordField, passwordInput, getSelectedExpiry, getSelectedViews, setPasswordEnabled } from './options.js';
import { showSuccess } from './success.js';

const shareBtn = $('#shareBtn');
const clearSendBtn = $('#clearSendBtn');

function buildUploadName(customName, originalName) {
  const clean = String(customName || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/[\\/]+/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) return originalName || 'file';
  if (/\.[A-Za-z0-9]{1,10}$/.test(clean)) return clean;

  const orig = String(originalName || '');
  const dot = orig.lastIndexOf('.');
  if (dot > 0) {
    const ext = orig.slice(dot);
    if (/^\.[A-Za-z0-9]{1,10}$/.test(ext)) return clean + ext;
  }
  return clean;
}

function hasBlockedExtension(name) {
  const match = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
  return Boolean(match && BLOCKED_EXTENSIONS.has(match[1].toLowerCase()));
}

function clearSendEntry() {
  const hadContent = sendText.value.length > 0
    || Boolean(selectedFile)
    || Object.keys(shareNames).some((key) => String(shareNames[key] || '').trim().length > 0)
    || Boolean(passwordInput.value)
    || Boolean(passwordField.classList.contains('is-on'));

  sendText.value = '';
  sendText.scrollTop = 0;
  updateEditorGutter();
  clearSelectedFile();
  Object.keys(shareNames).forEach((key) => { shareNames[key] = ''; });
  if (shareNameInput) shareNameInput.value = '';
  syncEditorName();
  setPasswordEnabled(false, false);

  if (isTextMode()) sendText.focus({ preventScroll: true });
  else dropZone.focus({ preventScroll: true });

  if (hadContent) showToast('Send box cleared — add your next text, code, file or image.', 'info');
}

async function handleShare() {
  const isFileMode = activeTab === 'file' || activeTab === 'image';
  const sharingFile = isFileMode ? selectedFile : null;
  const sharingText = isFileMode ? '' : sendText.value;

  if (isFileMode) {
    if (!selectedFile) {
      showToast('Choose a file first — drop one, browse, or paste an image.', 'error');
      focusDropTarget();
      return;
    }
    if (selectedFile.size > MAX_FILE_SIZE) {
      showToast('File is too large. Maximum size is 50 MB.', 'error');
      return;
    }
  } else {
    if (!sharingText.trim()) {
      showToast('Write or paste something to share first.', 'error');
      sendText.focus();
      return;
    }
    if (sharingText.length > MAX_TEXT_LENGTH) {
      showToast('Text is too long. Maximum is 200,000 characters.', 'error');
      sendText.focus();
      return;
    }
  }

  const password = passwordInput.value;
  if (password && password.length < 4) {
    showToast('Password must be at least 4 characters.', 'error');
    setPasswordEnabled(true, false);
    passwordInput.focus();
    return;
  }

  const customName = currentShareName();
  let uploadName = sharingFile ? sharingFile.name : '';
  if (isFileMode && customName) {
    uploadName = buildUploadName(customName, sharingFile.name);
    if (hasBlockedExtension(uploadName)) {
      showToast('That name ends with a blocked file type. Please choose another name.', 'error');
      if (shareNameInput) {
        shareNameInput.focus();
        shareNameInput.select();
      }
      return;
    }
  }

  const expiryMinutes = getSelectedExpiry();
  const burnAfterRead = burnCheckbox.checked;
  const maxViews = burnAfterRead ? 1 : Number(getSelectedViews());

  setButtonLoading(shareBtn, true, 'Sharing…');
  if (clearSendBtn) clearSendBtn.disabled = true;

  try {
    let response;
    if (isFileMode) {
      const form = new FormData();
      form.append('file', sharingFile, uploadName);
      form.append('expiryMinutes', String(expiryMinutes));
      form.append('maxViews', String(maxViews));
      form.append('burnAfterRead', String(burnAfterRead));
      if (password) form.append('password', password);
      response = await requestShare('file', {
        method: 'POST',
        headers: { Accept: 'application/json' },
        body: form
      });
    } else {
      const payload = {
        text: sharingText,
        expiryMinutes,
        maxViews,
        burnAfterRead,
        password: password || undefined
      };
      response = await requestShare('text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(payload)
      });
    }

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      showToast(data.error || 'Could not create the share. Please try again.', 'error');
      return;
    }

    const textName = activeTab === 'code' ? 'snippet.py' : 'note.txt';
    const detail = {
      code: data.code,
      creatorToken: data.creatorToken,
      type: isFileMode ? 'file' : 'text',
      kind: isFileMode ? (sharingFile.type.indexOf('image/') === 0 ? 'image' : 'file') : 'text',
      name: isFileMode ? uploadName : (customName || textName),
      size: isFileMode ? sharingFile.size : byteLength(sharingText),
      mime: isFileMode ? (sharingFile.type || '') : 'text/plain',
      expiryMinutes,
      maxViews,
      burnAfterRead,
      expiresAt: data.expiresAt
    };
    document.dispatchEvent(new CustomEvent('share-created', { detail }));

    showSuccess(data.code, data.expiresAt, expiryMinutes, { burnAfterRead, maxViews });
    showToast(`Share created! Your code is ${data.code}.`, 'success');
  } catch (err) {
    showToast('Network error. Could not create the share. Please try again.', 'error');
  } finally {
    setButtonLoading(shareBtn, false);
    if (clearSendBtn) clearSendBtn.disabled = false;
  }
}

shareBtn.addEventListener('click', handleShare);

if (clearSendBtn) {
  clearSendBtn.addEventListener('click', clearSendEntry);
}
