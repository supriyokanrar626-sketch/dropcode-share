(function () {
  'use strict';

  const STORAGE_KEY = 'dropcode_my_shares';
  const RECENT_KEY = 'dropcode_recent_codes';
  const MAX_TEXT_LENGTH = 200000;
  const MAX_FILE_SIZE = 50 * 1024 * 1024;
  const IMAGE_PREVIEW_TYPES = /^image\/(png|jpe?g|gif|webp|bmp|avif)$/i;
  const AUTO_LANGS = [
    'javascript', 'typescript', 'python', 'java', 'c', 'cpp', 'csharp', 'go', 'rust',
    'php', 'ruby', 'bash', 'sql', 'json', 'xml', 'css', 'yaml', 'markdown', 'kotlin', 'swift'
  ];
  const LANG_INFO = {
    python: ['Python', 'app.py'],
    javascript: ['JavaScript', 'snippet.js'],
    typescript: ['TypeScript', 'snippet.ts'],
    java: ['Java', 'Main.java'],
    c: ['C', 'main.c'],
    cpp: ['C++', 'main.cpp'],
    csharp: ['C#', 'Program.cs'],
    go: ['Go', 'main.go'],
    rust: ['Rust', 'main.rs'],
    php: ['PHP', 'index.php'],
    ruby: ['Ruby', 'script.rb'],
    bash: ['Bash', 'script.sh'],
    shell: ['Shell', 'script.sh'],
    sql: ['SQL', 'query.sql'],
    json: ['JSON', 'data.json'],
    xml: ['XML', 'document.xml'],
    html: ['HTML', 'index.html'],
    css: ['CSS', 'styles.css'],
    yaml: ['YAML', 'config.yaml'],
    markdown: ['Markdown', 'notes.md'],
    kotlin: ['Kotlin', 'Main.kt'],
    swift: ['Swift', 'main.swift']
  };
  const EXPIRY_LABELS = { 10: '10 min', 60: '1 hour', 1440: '1 day', 10080: '7 days' };

  const ICONS = {
    clock: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.6"/><path d="M12 7.4V12l3 1.9"/></svg>',
    download: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v10.5m0 0 4.5-4.5M12 15.5 7.5 11"/><path d="M5 16v2a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18v-2"/></svg>',
    copy: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="8.5" y="8.5" width="11" height="11" rx="2"/><path d="M15.5 5.5v-.5a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 5v8A1.5 1.5 0 0 0 6 14.5h.5"/></svg>',
    file: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3.5h7l4 4V20a.8.8 0 0 1-.8.8H7.8A.8.8 0 0 1 7 20V4.3a.8.8 0 0 1 .8-.8z"/><path d="M14 3.5v4h4"/></svg>',
    folder: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 7.5V6A1.5 1.5 0 0 1 5 4.5h4l2 2h7A1.5 1.5 0 0 1 19.5 8v9a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 17V7.5z"/></svg>',
    code: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8.5 7 4 12l4.5 5M15.5 7 20 12l-4.5 5M13.4 4.8l-2.8 14.4"/></svg>',
    image: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="M4 17l5-4.5 3.5 3 3-2.5 4.5 4"/></svg>',
    trash: '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 7V5h4v2M7 7l.8 12.5h8.4L17 7M10 10.5v5.5M14 10.5v5.5"/></svg>'
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));
  const icon = (name) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = ICONS[name] || '';
    return tpl.content.firstElementChild;
  };
  const prefersReducedMotion = () => Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const scrollBehavior = () => (prefersReducedMotion() ? 'auto' : 'smooth');

  // Send form
  const sendCard = $('#sendCard');
  const textTab = $('#textTab');
  const codeTab = $('#codeTab');
  const fileTab = $('#fileTab');
  const imageTab = $('#imageTab');
  const textPane = $('#textPane');
  const editorArea = $('#editorArea');
  const sendText = $('#sendText');
  const editorGutter = $('#editorGutter');
  const editorFileName = $('#editorFileName');
  const editorFileMeta = $('#editorFileMeta');
  const editorHint = $('#editorHint');
  const dropZone = $('#dropZone');
  const fileInput = $('#fileInput');
  const selectedFileEl = $('#selectedFile');
  const selectedFileName = $('#selectedFileName');
  const selectedFileSize = $('#selectedFileSize');
  const removeFileBtn = $('#removeFileBtn');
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
  const shareNameInput = $('#shareNameInput');
  const shareBtn = $('#shareBtn');
  const clearSendBtn = $('#clearSendBtn');
  const sendForm = $('#sendForm');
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

  // Receive card
  const receiveCard = $('#receiveCard');
  const codeBoxes = $$('.code-box');
  const openBtn = $('#openBtn');
  const clearCodeBtn = $('#clearCodeBtn');
  const pasteCodeBtn = $('#pasteCodeBtn');
  const passwordForm = $('#passwordForm');
  const passwordPrompt = $('#passwordPrompt');
  const unlockPasswordInput = $('#unlockPasswordInput');
  const unlockBtn = $('#unlockBtn');
  const recentCodes = $('#recentCodes');
  const demoCodeBtn = $('#demoCodeBtn');
  const swapBtn = $('#swapBtn');

  // Bottom cards
  const receivedEmpty = $('#receivedEmpty');
  const receivedPanel = $('#receivedPanel');
  const receivedContent = $('#receivedContent');

  // My shares & toast
  const mySharesList = $('#mySharesList');
  const navSharesCount = $('#navSharesCount');
  const clearSharesBtn = $('#clearSharesBtn');
  const toastEl = $('#toast');

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------

  let activeTab = 'text';
  let selectedFile = null;
  let viewsBeforeBurn = '0';
  let pendingCode = null;
  let lastShare = null;
  let lastReceived = null;
  let openInFlight = false;
  let clearBusy = false;
  let gutterLines = 0;

  const EDITOR_MODES = {
    text: {
      name: 'note.txt',
      meta: 'UTF-8',
      placeholder: 'Paste text, code or a secret note here…\n\nIndentation is kept exactly as written.'
    },
    code: {
      name: 'snippet.py',
      meta: 'Python · UTF-8',
      placeholder: '# Paste a code snippet here…\n\ndef hello(name):\n    return f"Hello, {name}!"'
    }
  };
  const EDITOR_HINTS = {
    text: 'Indentation and line breaks are kept exactly as written • up to 200,000 characters.',
    code: 'Paste any language — it is shared exactly as written • up to 200,000 characters.',
    file: 'Files up to 50 MB. Executables and scripts like .exe, .bat or .sh are blocked.',
    image: 'Images up to 50 MB. PNG, JPG, GIF, WebP, BMP and AVIF show a preview when opened.'
  };
  const NAME_PLACEHOLDERS = {
    text: 'Optional — e.g. meeting notes',
    code: 'Optional — e.g. auth-helper.py',
    file: 'Optional — rename this file',
    image: 'Optional — rename this image'
  };
  const BLOCKED_EXTENSIONS = new Set(['exe', 'bat', 'cmd', 'sh', 'msi', 'dll', 'com', 'scr']);
  const shareNames = { text: '', code: '', file: '', image: '' };

  // -------------------------------------------------------------------------
  // Sticky-note toasts
  // -------------------------------------------------------------------------

  function showToast(message, kind) {
    const type = kind === 'error' || kind === 'success' ? kind : 'info';
    const note = document.createElement('div');
    note.className = `toast-note toast-${type}`;
    note.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const text = document.createElement('span');
    text.textContent = String(message);

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'Dismiss notification');
    close.textContent = '×';

    let removed = false;
    const remove = () => {
      if (removed) return;
      removed = true;
      note.classList.add('is-leaving');
      window.setTimeout(() => note.remove(), 220);
    };

    close.addEventListener('click', remove);
    note.append(text, close);

    while (toastEl.children.length >= 4) toastEl.firstElementChild.remove();
    toastEl.appendChild(note);
    window.setTimeout(remove, type === 'error' ? 6500 : 4500);
  }

  // -------------------------------------------------------------------------
  // Small utilities
  // -------------------------------------------------------------------------

  async function copyText(value) {
    const text = String(value == null ? '' : value);

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function' && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (err) {
        // Fall through to the older clipboard method.
      }
    }

    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.style.position = 'fixed';
    helper.style.top = '-1000px';
    helper.style.left = '-1000px';
    helper.style.opacity = '0';
    document.body.appendChild(helper);

    const previousFocus = document.activeElement;
    let ok = false;
    try {
      helper.focus();
      helper.select();
      helper.setSelectionRange(0, text.length);
      ok = document.execCommand('copy');
    } catch (err) {
      ok = false;
    }

    helper.remove();
    if (previousFocus && typeof previousFocus.focus === 'function') {
      try { previousFocus.focus(); } catch (err) { /* ignore */ }
    }
    return ok;
  }

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n < 0) return '';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  }

  function formatRemaining(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return 'expired';
    const totalMinutes = Math.floor(ms / 60000);
    if (totalMinutes < 1) return 'less than a minute';
    if (totalMinutes < 60) return `${totalMinutes} min`;
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours < 24) return minutes ? `${hours}h ${minutes}m` : `${hours}h`;
    const days = Math.floor(hours / 24);
    const restHours = hours % 24;
    return restHours ? `${days}d ${restHours}h` : `${days}d`;
  }

  function formatCountdown(ms) {
    if (!Number.isFinite(ms) || ms <= 0) return 'Expired';
    const total = Math.ceil(ms / 1000);
    const days = Math.floor(total / 86400);
    if (total >= 86400) return `${days}d ${Math.floor((total % 86400) / 3600)}h`;
    if (total > 3600) return `${Math.floor(total / 3600)}h ${Math.floor((total % 3600) / 60)}m`;
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  function expiryPhrase(expiresAt) {
    const time = new Date(expiresAt).getTime();
    if (!Number.isFinite(time) || time <= Date.now()) return 'Expired';
    return `Expires in ${formatRemaining(time - Date.now())}`;
  }

  function setButtonLoading(button, loading, loadingText) {
    const label = button.querySelector('.btn-label') || button;
    if (!button.dataset.idleLabel) button.dataset.idleLabel = label.textContent;
    label.textContent = loading ? loadingText : button.dataset.idleLabel;
    button.classList.toggle('is-loading', loading);
    button.disabled = loading;
  }

  function byteLength(text) {
    try {
      return new Blob([text]).size;
    } catch (err) {
      return text.length;
    }
  }

  // -------------------------------------------------------------------------
  // Send form: tabs & editor
  // -------------------------------------------------------------------------

  const TAB_BUTTONS = { text: textTab, code: codeTab, file: fileTab, image: imageTab };
  const isTextMode = () => activeTab === 'text' || activeTab === 'code';

  function syncFilePane() {
    if (isTextMode()) {
      dropZone.hidden = false;
      selectedFileEl.hidden = true;
    } else {
      dropZone.hidden = Boolean(selectedFile);
      selectedFileEl.hidden = !selectedFile;
    }
  }

  function currentShareName() {
    return String(shareNames[activeTab] || '').trim();
  }

  function syncEditorName() {
    if (!isTextMode()) return;
    const mode = EDITOR_MODES[activeTab];
    const custom = currentShareName();
    editorFileName.textContent = custom || mode.name;
    editorFileName.title = custom ? `Custom name: ${custom}` : '';
  }

  function syncNameInput() {
    if (!shareNameInput) return;
    shareNameInput.value = shareNames[activeTab] || '';
    shareNameInput.placeholder = NAME_PLACEHOLDERS[activeTab] || NAME_PLACEHOLDERS.text;
  }

  function setActiveTab(tab) {
    activeTab = TAB_BUTTONS[tab] ? tab : 'text';
    const textMode = isTextMode();

    Object.keys(TAB_BUTTONS).forEach((key) => {
      const button = TAB_BUTTONS[key];
      const on = key === activeTab;
      button.classList.toggle('active', on);
      button.setAttribute('aria-selected', on ? 'true' : 'false');
    });

    textPane.hidden = !textMode;
    editorArea.classList.toggle('mode-text', textMode);
    editorArea.classList.toggle('mode-file', !textMode);

    if (textMode) {
      const mode = EDITOR_MODES[activeTab];
      editorFileMeta.textContent = mode.meta;
      sendText.placeholder = mode.placeholder;
      textPane.setAttribute('aria-labelledby', activeTab === 'code' ? 'codeTab' : 'textTab');
      syncEditorName();
    }

    syncNameInput();
    fileInput.accept = activeTab === 'image' ? 'image/*' : '';
    editorHint.textContent = EDITOR_HINTS[activeTab];
    syncFilePane();
  }

  function updateEditorGutter() {
    const count = Math.max(1, sendText.value.split('\n').length);
    if (count !== gutterLines) {
      let out = '';
      for (let i = 1; i <= count; i += 1) out += (i === 1 ? '' : '\n') + i;
      editorGutter.textContent = out;
      gutterLines = count;
    }
    editorGutter.scrollTop = sendText.scrollTop;
  }

  sendText.addEventListener('input', updateEditorGutter);
  sendText.addEventListener('scroll', () => { editorGutter.scrollTop = sendText.scrollTop; });

  textTab.addEventListener('click', () => setActiveTab('text'));
  codeTab.addEventListener('click', () => setActiveTab('code'));
  fileTab.addEventListener('click', () => setActiveTab('file'));
  imageTab.addEventListener('click', () => setActiveTab('image'));

  if (shareNameInput) {
    shareNameInput.addEventListener('input', () => {
      shareNames[activeTab] = shareNameInput.value;
      if (isTextMode()) syncEditorName();
    });
  }

  // -------------------------------------------------------------------------
  // Send form: expiry chips, view chips, burn checkbox, password tools
  // -------------------------------------------------------------------------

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

  // -------------------------------------------------------------------------
  // Send form: file picking (click, drag & drop, paste)
  // -------------------------------------------------------------------------

  function clearSelectedFile() {
    selectedFile = null;
    fileInput.value = '';
    selectedFileName.textContent = '';
    selectedFileSize.textContent = '';
    dropZone.classList.remove('drag-over');
    syncFilePane();
  }

  function chooseFile(file) {
    if (!file) return;
    if (file.size > MAX_FILE_SIZE) {
      showToast('File is too large. Maximum size is 50 MB.', 'error');
      return;
    }

    const type = file.type || '';
    const fallbackExt = (type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace(/[^a-z0-9]/gi, '') || 'png';
    const picked = file.name ? file : new File([file], `pasted-image.${fallbackExt}`, { type: type || 'image/png' });

    selectedFile = picked;
    selectedFileName.textContent = picked.name;
    selectedFileSize.textContent = formatBytes(picked.size);

    const fromTextTab = isTextMode();
    let target = activeTab;
    if (fromTextTab) target = type.indexOf('image/') === 0 ? 'image' : 'file';
    else if (activeTab === 'image' && type.indexOf('image/') !== 0) target = 'file';
    setActiveTab(target);
  }

  dropZone.addEventListener('click', () => fileInput.click());
  dropZone.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      fileInput.click();
    }
  });

  fileInput.addEventListener('change', () => {
    const file = fileInput.files && fileInput.files[0];
    if (!file) return;
    chooseFile(file);
    if (selectedFile !== file) fileInput.value = '';
  });

  removeFileBtn.addEventListener('click', clearSelectedFile);

  let dragDepth = 0;
  dropZone.addEventListener('dragenter', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepth += 1;
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragover', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepth = Math.max(0, dragDepth - 1);
    if (dragDepth === 0) dropZone.classList.remove('drag-over');
  });
  dropZone.addEventListener('drop', (event) => {
    event.preventDefault();
    event.stopPropagation();
    dragDepth = 0;
    dropZone.classList.remove('drag-over');
    const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
    if (file) chooseFile(file);
  });

  // Stop the browser from navigating away when a file is dropped outside the drop zone.
  window.addEventListener('dragover', (event) => {
    const types = event.dataTransfer && event.dataTransfer.types;
    if (types && Array.prototype.indexOf.call(types, 'Files') !== -1) event.preventDefault();
  });
  window.addEventListener('drop', (event) => {
    if (event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files.length > 0) {
      event.preventDefault();
    }
  });

  // Ctrl+V with an image anywhere on the page selects it as the file to share.
  document.addEventListener('paste', (event) => {
    const items = event.clipboardData && event.clipboardData.items;
    if (!items) return;

    for (const item of items) {
      if (item.kind === 'file' && item.type && item.type.indexOf('image/') === 0) {
        const file = item.getAsFile();
        if (!file) return;
        event.preventDefault();
        if (!sendForm.hidden) {
          chooseFile(file);
          if (selectedFile) showToast('Image pasted and ready to share!', 'info');
        }
        return;
      }
    }
  });

  // -------------------------------------------------------------------------
  // Send form: create share, success panel, countdown, QR
  // -------------------------------------------------------------------------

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
      let data;
      let creatorToken;

      if (isFileMode) {
        // Files are uploaded in three steps so large files never pass through the
        // app server: init (reserve a code + signed URL) -> direct upload to
        // storage -> complete (start the expiry clock).
        const initResponse = await fetch('/api/share/file/init', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            filename: uploadName,
            size: sharingFile.size,
            mime: sharingFile.type || 'application/octet-stream',
            expiryMinutes,
            maxViews,
            burnAfterRead,
            password: password || undefined
          })
        });
        const initData = await initResponse.json().catch(() => ({}));
        if (!initResponse.ok) {
          showToast(initData.error || 'Could not start the upload. Please try again.', 'error');
          return;
        }

        creatorToken = initData.creatorToken;
        setButtonLoading(shareBtn, true, 'Uploading…');

        const uploadForm = new FormData();
        uploadForm.append('cacheControl', '3600');
        uploadForm.append('', sharingFile, uploadName);
        let uploadResponse;
        try {
          uploadResponse = await fetch(initData.uploadUrl, {
            method: 'PUT',
            headers: { 'x-upsert': 'false', Accept: 'application/json' },
            body: uploadForm
          });
        } catch (uploadErr) {
          showToast('Could not upload the file. Check your connection and try again.', 'error');
          return;
        }
        if (!uploadResponse.ok) {
          const uploadError = await uploadResponse.json().catch(() => ({}));
          const message = uploadError.message || uploadError.error || 'Please try again.';
          showToast(`Could not upload the file: ${message}`, 'error');
          return;
        }

        const completeResponse = await fetch('/api/share/file/complete', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            'x-creator-token': creatorToken
          },
          body: JSON.stringify({ code: initData.code })
        });
        data = await completeResponse.json().catch(() => ({}));
        if (!completeResponse.ok) {
          showToast(data.error || 'Could not finish the upload. Please try again.', 'error');
          return;
        }
      } else {
        const response = await fetch('/api/share/text', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            text: sharingText,
            expiryMinutes,
            maxViews,
            burnAfterRead,
            password: password || undefined
          })
        });
        data = await response.json().catch(() => ({}));
        if (!response.ok) {
          showToast(data.error || 'Could not create the share. Please try again.', 'error');
          return;
        }
        creatorToken = data.creatorToken;
      }

      const textName = activeTab === 'code' ? 'snippet.py' : 'note.txt';
      addMyShare({
        code: data.code,
        creatorToken,
        type: isFileMode ? 'file' : 'text',
        kind: isFileMode ? (sharingFile.type.indexOf('image/') === 0 ? 'image' : 'file') : 'text',
        name: isFileMode ? uploadName : (customName || textName),
        size: isFileMode ? sharingFile.size : byteLength(sharingText),
        mime: isFileMode ? (sharingFile.type || '') : 'text/plain',
        expiryMinutes,
        maxViews,
        burnAfterRead,
        expiresAt: data.expiresAt
      });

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

  function focusDropTarget() {
    if (activeTab === 'file' || activeTab === 'image') {
      if (selectedFile) removeFileBtn.focus();
      else dropZone.focus();
    } else {
      sendText.focus();
    }
  }

  function drawQrFallback(canvas) {
    const context = canvas && canvas.getContext ? canvas.getContext('2d') : null;
    if (!context) return;
    const size = canvas.width;
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, size, size);
    context.strokeStyle = '#1e1e27';
    context.lineWidth = Math.max(4, size / 40);
    context.strokeRect(8, 8, size - 16, size - 16);
    context.fillStyle = '#1e1e27';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.font = `600 ${Math.round(size / 14)}px sans-serif`;
    context.fillText('QR needs', size / 2, size / 2 - size / 18);
    context.fillText('internet', size / 2, size / 2 + size / 16);
  }

  function drawQr(canvas, link) {
    if (!canvas) return;
    const context = canvas.getContext('2d');
    if (context) context.clearRect(0, 0, canvas.width, canvas.height);
    if (typeof window.QRCode === 'undefined' || typeof window.QRCode.toCanvas !== 'function') {
      drawQrFallback(canvas);
      return;
    }

    try {
      const result = window.QRCode.toCanvas(canvas, link, {
        width: 208,
        margin: 1,
        color: { dark: '#1e1e27', light: '#ffffff' }
      });
      if (result && typeof result.catch === 'function') {
        result.catch((err) => {
          console.warn('QR code could not be drawn:', err);
          drawQrFallback(canvas);
        });
      }
    } catch (err) {
      console.warn('QR code could not be drawn:', err);
      drawQrFallback(canvas);
    }
  }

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
    setPasswordEnabled(false, false);
    burnCheckbox.checked = false;
    viewsBeforeBurn = '0';
    setViewsSelected('0');
    applyBurnLock();
    setExpirySelected('60');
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

  // -------------------------------------------------------------------------
  // Receive: 4-character code boxes
  // -------------------------------------------------------------------------

  function sanitizeCodePart(value) {
    return String(value == null ? '' : value).toUpperCase().replace(/[^A-Z0-9]/g, '');
  }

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

  // -------------------------------------------------------------------------
  // Receive: fetch, inline password, demo code, recent codes
  // -------------------------------------------------------------------------

  function hidePasswordForm() {
    if (!passwordForm) return;
    passwordForm.hidden = true;
    passwordForm.classList.remove('is-shaking');
    unlockPasswordInput.value = '';
    unlockPasswordInput.disabled = false;
    pendingCode = null;
    setButtonLoading(unlockBtn, false);
  }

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
      const response = await fetch(`/api/share/${encodeURIComponent(code)}`, {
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
        const response = await fetch(`/api/share/${encodeURIComponent(code)}/unlock`, {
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

  // -------------------------------------------------------------------------
  // Received content window
  // -------------------------------------------------------------------------

  const FILE_ILLUSTRATION = '<svg class="file-illustration" viewBox="0 0 48 56" aria-hidden="true"><path d="M9 5h19l11 11v35H9z" fill="#fffdf8" stroke="#1e1e27" stroke-width="2.4" stroke-linejoin="round"/><path d="M28 5v11h11" fill="#e9e2ff" stroke="#1e1e27" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 28h16M16 35h16M16 42h10" fill="none" stroke="#1e1e27" stroke-width="2.2" stroke-linecap="round"/></svg>';

  function handleOpenedShare(code, data) {
    const entry = {
      code: data.code || code,
      data,
      receivedAt: Date.now()
    };
    lastReceived = entry;
    fillCode(entry.code);
    syncMyShareViews(entry.code, data);
    addRecentCode(entry.code);
    renderReceived(entry);
    showToast(`Code ${entry.code} opened.`, 'success');
    if (typeof receivedPanel.scrollIntoView === 'function') {
      receivedPanel.scrollIntoView({ block: 'nearest', behavior: scrollBehavior() });
    }
  }

  function dismissReceived() {
    lastReceived = null;
    receivedContent.textContent = '';
    receivedPanel.hidden = true;
    receivedEmpty.hidden = false;
  }

  function downloadText(text, code) {
    try {
      const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `dropcode-${code}.txt`;
      anchor.style.display = 'none';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Downloaded dropcode-${code}.txt`, 'success');
    } catch (err) {
      showToast('Could not download the text.', 'error');
    }
  }

  function highlightReceivedText(text) {
    const hasHljs = window.hljs && typeof window.hljs.highlightAuto === 'function' && typeof window.hljs.highlight === 'function';
    if (!hasHljs) return { lang: 'plaintext', html: null };

    try {
      if (text.length <= 60000) {
        const result = window.hljs.highlightAuto(text, AUTO_LANGS);
        if (result && typeof result.value === 'string') {
          return { lang: result.language || 'plaintext', html: result.value };
        }
        return { lang: 'plaintext', html: null };
      }
      const result = window.hljs.highlight(text, { language: 'plaintext', ignoreIllegals: true });
      return { lang: 'plaintext', html: result && typeof result.value === 'string' ? result.value : null };
    } catch (err) {
      return { lang: 'plaintext', html: null };
    }
  }

  function buildCodeView(text, highlightedHtml) {
    const view = document.createElement('div');
    view.className = 'code-view';

    const lines = text.replace(/\r\n?/g, '\n').split('\n');
    const gutter = document.createElement('div');
    gutter.className = 'code-gutter';
    gutter.setAttribute('aria-hidden', 'true');
    let numbers = '';
    for (let i = 1; i <= lines.length; i += 1) numbers += (i === 1 ? '' : '\n') + i;
    gutter.textContent = numbers;

    const pre = document.createElement('pre');
    pre.className = 'code-pre';
    const code = document.createElement('code');
    code.className = 'hljs';
    if (typeof highlightedHtml === 'string') code.innerHTML = highlightedHtml;
    else code.textContent = lines.join('\n');
    pre.appendChild(code);

    view.append(gutter, pre);
    return view;
  }

  function createWindowBar(iconName, name, metaText, copyPayload) {
    const bar = document.createElement('div');
    bar.className = 'code-window-bar';
    bar.appendChild(icon(iconName));
    if (!bar.firstElementChild) {
      bar.appendChild(icon('file'));
    }

    const nameEl = document.createElement('span');
    nameEl.className = 'cw-name';
    nameEl.textContent = name;

    const metaEl = document.createElement('span');
    metaEl.className = 'cw-meta';
    metaEl.textContent = metaText;

    bar.append(nameEl, metaEl);

    if (copyPayload != null) {
      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'cw-copy';
      copyBtn.title = 'Copy raw text';
      copyBtn.appendChild(icon('copy'));
      const label = document.createElement('span');
      label.textContent = 'Copy';
      copyBtn.appendChild(label);

      copyBtn.addEventListener('click', async () => {
        const ok = await copyText(copyPayload);
        if (ok) {
          label.textContent = 'Copied!';
          window.setTimeout(() => { label.textContent = 'Copy'; }, 1500);
          showToast('Copied the raw text.', 'success');
        } else {
          showToast('Could not copy the text. Select it and copy manually.', 'error');
        }
      });
      bar.appendChild(copyBtn);
    }

    return bar;
  }

  function createFileStage(name, size, mime) {
    const stage = document.createElement('div');
    stage.className = 'file-stage';

    const tpl = document.createElement('template');
    tpl.innerHTML = FILE_ILLUSTRATION;
    stage.appendChild(tpl.content.firstElementChild);

    const info = document.createElement('div');
    info.className = 'file-stage-info';

    const nameEl = document.createElement('span');
    nameEl.className = 'received-file-name';
    nameEl.textContent = name;

    const sizeEl = document.createElement('span');
    sizeEl.className = 'received-file-size';
    const parts = [formatBytes(Number(size) || 0)];
    if (mime && mime !== 'application/octet-stream') parts.push(mime);
    sizeEl.textContent = parts.filter(Boolean).join(' • ') || 'File';

    info.append(nameEl, sizeEl);
    stage.appendChild(info);
    return stage;
  }

  function createCountdownFoot() {
    const item = document.createElement('span');
    item.className = 'foot-item';
    item.appendChild(icon('clock'));
    const label = document.createElement('span');
    label.id = 'receivedCountdown';
    label.textContent = 'Expires in --:--';
    item.appendChild(label);
    return item;
  }

  function createBurnState(burn) {
    const wrap = document.createElement('span');
    wrap.className = 'burn-state';
    wrap.classList.toggle('is-off', !burn);
    const dot = document.createElement('i');
    dot.className = 'burn-dot';
    dot.setAttribute('aria-hidden', 'true');
    wrap.appendChild(dot);
    wrap.append(burn ? 'Burn after read' : 'Not burn-after-read');
    return wrap;
  }

  function createDownloadLink(href, filename, labelText) {
    const link = document.createElement('a');
    link.className = 'btn btn-outline btn-small';
    link.href = href;
    link.setAttribute('download', filename || '');
    link.appendChild(icon('download'));
    const label = document.createElement('span');
    label.className = 'btn-label';
    label.textContent = labelText;
    link.appendChild(label);
    return link;
  }

  function createDownloadButton(labelText, onClick) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn btn-outline btn-small';
    button.appendChild(icon('download'));
    const label = document.createElement('span');
    label.className = 'btn-label';
    label.textContent = labelText;
    button.appendChild(label);
    button.addEventListener('click', onClick);
    return button;
  }

  function renderReceived(entry) {
    if (!entry || !entry.data) return;
    const data = entry.data;
    const code = entry.code;

    receivedContent.textContent = '';

    const topline = document.createElement('div');
    topline.className = 'received-topline';
    const meta = document.createElement('p');
    meta.className = 'received-meta';
    meta.append('Code ');
    const codeEl = document.createElement('strong');
    codeEl.textContent = code;
    meta.appendChild(codeEl);
    meta.append(data.type === 'file' ? ' • File share' : ' • Text share');

    const dismissBtn = document.createElement('button');
    dismissBtn.type = 'button';
    dismissBtn.className = 'dismiss-btn';
    dismissBtn.textContent = 'Dismiss';
    dismissBtn.setAttribute('aria-label', `Dismiss received share ${code}`);
    dismissBtn.addEventListener('click', () => {
      dismissReceived();
      showToast('Received content closed.', 'info');
    });
    topline.append(meta, dismissBtn);
    receivedContent.appendChild(topline);

    const win = document.createElement('div');
    win.className = 'code-window';
    const foot = document.createElement('div');
    foot.className = 'received-foot';
    const burn = typeof data.burnAfterRead === 'boolean' ? data.burnAfterRead : data.maxViews === 1;

    if (data.type === 'file' && data.file) {
      const file = data.file;
      const name = file.name || 'file';
      const size = Number(file.size) || 0;
      const mime = file.mime || 'application/octet-stream';
      const downloadUrl = `/api/share/${encodeURIComponent(code)}/download?token=${encodeURIComponent(data.accessToken || '')}`;
      const iconName = mime.indexOf('image/') === 0 ? 'image' : 'file';

      win.appendChild(createWindowBar(iconName, name, `${formatBytes(size) || '0 B'} • ${mime}`, null));

      if (IMAGE_PREVIEW_TYPES.test(mime)) {
        const stage = document.createElement('div');
        stage.className = 'image-stage';
        const img = document.createElement('img');
        img.className = 'received-image';
        img.alt = `Shared image ${name}`;
        img.decoding = 'async';
        img.src = `${downloadUrl}&preview=1`;
        img.addEventListener('error', () => {
          const fallback = createFileStage(name, size, mime);
          if (stage.parentNode) stage.replaceWith(fallback);
          showToast('Image preview could not load. You can still download the file.', 'info');
        });
        stage.appendChild(img);
        win.appendChild(stage);
      } else {
        win.appendChild(createFileStage(name, size, mime));
      }

      foot.append(
        createCountdownFoot(),
        createBurnState(burn),
        createDownloadLink(downloadUrl, name, 'Download')
      );
    } else {
      const raw = typeof data.text === 'string' ? data.text : '';
      const highlighted = highlightReceivedText(raw);
      const lang = highlighted.lang;
      const info = LANG_INFO[lang]
        || (lang && lang !== 'plaintext'
          ? [lang.charAt(0).toUpperCase() + lang.slice(1), 'snippet.txt']
          : ['Plain text', 'note.txt']);
      const normalized = raw.replace(/\r\n?/g, '\n');
      const lines = normalized.split('\n').length;
      const size = byteLength(raw);
      const savedEntry = myShares.find((item) => item.code === code);
      const savedName = savedEntry && savedEntry.type === 'text' ? savedEntry.name : '';

      win.appendChild(createWindowBar(
        'file',
        savedName || info[1],
        `${info[0]} • ${lines} line${lines === 1 ? '' : 's'} • ${formatBytes(size)}`,
        raw
      ));
      win.appendChild(buildCodeView(raw, highlighted.html));

      foot.append(
        createCountdownFoot(),
        createBurnState(burn),
        createDownloadButton('Download .txt', () => downloadText(raw, code))
      );
    }

    receivedContent.append(win, foot);
    receivedEmpty.hidden = true;
    receivedPanel.hidden = false;
    updateReceivedCountdown();
  }

  function updateReceivedCountdown() {
    if (!lastReceived) return;
    const label = document.getElementById('receivedCountdown');
    if (!label) return;
    const expiresAt = new Date(lastReceived.data && lastReceived.data.expiresAt).getTime();
    const remaining = expiresAt - Date.now();
    label.textContent = Number.isFinite(remaining) && remaining > 0
      ? `Expires in ${formatCountdown(remaining)}`
      : 'Expired';
  }

  // -------------------------------------------------------------------------
  // My Shares (localStorage: dropcode_my_shares)
  // -------------------------------------------------------------------------

  let myShares = [];
  let recentCodeList = [];

  function normalizeMyShare(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const code = sanitizeCodePart(raw.code).slice(0, 4);
    if (code.length !== 4) return null;

    const type = raw.type === 'file' ? 'file' : 'text';
    let kind = 'text';
    if (raw.kind === 'image' || raw.kind === 'file' || raw.kind === 'text') kind = raw.kind;
    else if (type === 'file') kind = 'file';

    const burnAfterRead = Boolean(raw.burnAfterRead);
    const maxViews = raw.maxViews === 1 || raw.maxViews === 5 ? raw.maxViews : 0;
    const viewCountNumber = Number(raw.viewCount);

    return {
      code,
      creatorToken: typeof raw.creatorToken === 'string' ? raw.creatorToken : '',
      type,
      kind,
      name: typeof raw.name === 'string' && raw.name ? raw.name : (type === 'file' ? 'file' : 'note.txt'),
      size: Number(raw.size) > 0 ? Number(raw.size) : 0,
      mime: typeof raw.mime === 'string' ? raw.mime : '',
      expiryMinutes: Number(raw.expiryMinutes) || 60,
      maxViews: burnAfterRead ? 1 : maxViews,
      burnAfterRead,
      expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : '',
      viewCount: raw.viewCount == null || !Number.isFinite(viewCountNumber) ? null : Math.max(0, Math.round(viewCountNumber))
    };
  }

  function loadMyShares() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map(normalizeMyShare).filter(Boolean).slice(0, 40);
    } catch (err) {
      return [];
    }
  }

  function saveMyShares() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(myShares));
    } catch (err) {
      console.warn('Could not save My Shares locally:', err);
    }
  }

  function isShareExpired(entry) {
    const time = new Date(entry.expiresAt).getTime();
    return !Number.isFinite(time) || time <= Date.now();
  }

  function addMyShare(entry) {
    const normalized = normalizeMyShare(entry);
    if (!normalized) return;
    myShares = [normalized, ...myShares.filter((item) => item.code !== normalized.code)].slice(0, 40);
    saveMyShares();
    renderMyShares();
  }

  function removeMyShare(code) {
    myShares = myShares.filter((item) => item.code !== code);
    saveMyShares();
  }

  function syncMyShareViews(code, data) {
    if (!data) return;
    const entry = myShares.find((item) => item.code === code);
    if (!entry) return;

    let changed = false;
    if (typeof data.viewCount === 'number' && entry.viewCount !== data.viewCount) {
      entry.viewCount = data.viewCount;
      changed = true;
    }
    if ((data.maxViews === 0 || data.maxViews === 1 || data.maxViews === 5) && entry.maxViews !== data.maxViews) {
      entry.maxViews = data.maxViews;
      changed = true;
    }
    if (changed) {
      saveMyShares();
      renderMyShares();
    }
  }

  function shareTypeLabel(entry) {
    if (entry.kind === 'image') return 'Image';
    if (entry.kind === 'file') return 'File';
    return 'Text';
  }

  function shareIconName(entry) {
    if (entry.kind === 'image') return 'image';
    if (entry.kind === 'file') return 'file';
    const codeLike = /\.(py|js|mjs|cjs|jsx|ts|tsx|java|c|h|cpp|hpp|cs|go|rs|rb|php|sh|sql|json|html|css|xml|yml|yaml|md|kt|swift)$/i;
    return codeLike.test(entry.name || '') ? 'code' : 'file';
  }

  function buildShareMeta(entry, expired) {
    const parts = [shareTypeLabel(entry)];

    const size = formatBytes(entry.size);
    if (size) parts.push(size);

    parts.push(EXPIRY_LABELS[entry.expiryMinutes] || `${entry.expiryMinutes} min`);

    if (entry.burnAfterRead) {
      parts.push('Burn after read');
    } else if (entry.maxViews === 0) {
      parts.push('Unlimited views');
    } else if (entry.viewCount != null) {
      const views = Math.min(entry.viewCount, entry.maxViews);
      parts.push(`${views}/${entry.maxViews} view${entry.maxViews === 1 ? '' : 's'}`);
    } else {
      parts.push(`${entry.maxViews} view${entry.maxViews === 1 ? '' : 's'}`);
    }

    if (expired) parts.push('Expired');
    return parts.join(' • ');
  }

  const EMPTY_SHARES_SVG = '<svg viewBox="0 0 74 54" fill="none" stroke="#6b4df0" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 15h15l4 5h21v22H17z" fill="#f1ecff"/><path d="M17 15v-4h14l4 4"/><path d="M27 30h20M27 36h12" stroke="#1e1e27"/><path d="M8 9l4 4M66 8l-4 4M62 48l4-4" stroke="#b9a7ff"/></svg>';

  function renderMyShares() {
    const activeCount = myShares.filter((entry) => !isShareExpired(entry)).length;
    if (navSharesCount) navSharesCount.textContent = String(activeCount);
    if (clearSharesBtn) {
      clearSharesBtn.disabled = clearBusy || myShares.length === 0;
      if (!clearBusy) clearSharesBtn.textContent = 'Clear all';
    }

    mySharesList.textContent = '';

    if (myShares.length === 0) {
      const li = document.createElement('li');
      li.className = 'empty-shares';
      const tpl = document.createElement('template');
      tpl.innerHTML = EMPTY_SHARES_SVG;
      li.appendChild(tpl.content.firstElementChild);
      const p = document.createElement('p');
      p.textContent = 'No shares yet. Create one above — it will show up here with its code.';
      li.appendChild(p);
      mySharesList.appendChild(li);
      return;
    }

    myShares.forEach((entry) => {
      const expired = isShareExpired(entry);
      const row = document.createElement('li');
      row.className = `share-row${expired ? ' expired' : ''}`;
      row.dataset.code = entry.code;

      const kind = document.createElement('span');
      kind.className = 'share-kind';
      kind.setAttribute('aria-hidden', 'true');
      kind.appendChild(icon(shareIconName(entry)));

      const info = document.createElement('span');
      info.className = 'share-info';

      const nameEl = document.createElement('span');
      nameEl.className = 'share-name';
      nameEl.textContent = entry.name;
      nameEl.title = entry.name;

      const metaEl = document.createElement('span');
      metaEl.className = 'share-meta';
      metaEl.textContent = buildShareMeta(entry, expired);

      info.append(nameEl, metaEl);

      const codeEl = document.createElement('span');
      codeEl.className = 'share-code';
      codeEl.textContent = entry.code;
      codeEl.title = `Code ${entry.code}`;

      const actions = document.createElement('span');
      actions.className = 'share-actions';

      const copyBtn = document.createElement('button');
      copyBtn.type = 'button';
      copyBtn.className = 'icon-action copy-code-btn';
      copyBtn.dataset.action = 'copy';
      copyBtn.dataset.code = entry.code;
      copyBtn.setAttribute('aria-label', `Copy code ${entry.code}`);
      copyBtn.title = `Copy code ${entry.code}`;
      copyBtn.appendChild(icon('copy'));

      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'icon-action danger';
      removeBtn.dataset.action = 'delete';
      removeBtn.dataset.code = entry.code;
      removeBtn.setAttribute('aria-label', expired ? `Remove expired share ${entry.code}` : `Delete share ${entry.code}`);
      removeBtn.title = expired ? `Remove expired share ${entry.code}` : `Delete share ${entry.code}`;
      removeBtn.appendChild(icon('trash'));

      actions.append(copyBtn, removeBtn);
      row.append(kind, info, codeEl, actions);
      mySharesList.appendChild(row);
    });
  }

  async function handleDeleteShare(code, button) {
    const entry = myShares.find((item) => item.code === code);
    if (!entry) return;

    if (isShareExpired(entry) || !entry.creatorToken) {
      removeMyShare(code);
      renderMyShares();
      showToast(`Removed share ${code} from this device.`, 'success');
      return;
    }

    if (button && button.classList.contains('is-loading')) return;
    if (button) {
      button.classList.add('is-loading');
      button.disabled = true;
    }
    if (clearSharesBtn && !clearBusy) clearSharesBtn.disabled = true;

    try {
      const response = await fetch(`/api/share/${encodeURIComponent(code)}`, {
        method: 'DELETE',
        headers: { 'x-creator-token': entry.creatorToken, Accept: 'application/json' }
      });
      const data = await response.json().catch(() => ({}));

      if (response.ok) {
        removeMyShare(code);
        renderMyShares();
        showToast(`Share ${code} deleted.`, 'success');
        return;
      }

      if (response.status === 404) {
        removeMyShare(code);
        renderMyShares();
        showToast(`Share ${code} was already gone — removed from your list.`, 'info');
        return;
      }

      showToast(data.error || `Could not delete share ${code}.`, 'error');
    } catch (err) {
      showToast('Network error. Could not delete the share. Please try again.', 'error');
    } finally {
      if (button) {
        button.classList.remove('is-loading');
        button.disabled = false;
      }
      if (clearSharesBtn) clearSharesBtn.disabled = clearBusy || myShares.length === 0;
    }
  }

  mySharesList.addEventListener('click', async (event) => {
    const button = event.target.closest('button[data-action]');
    if (!button || !mySharesList.contains(button)) return;
    const code = button.dataset.code;
    if (!code) return;

    if (button.dataset.action === 'copy') {
      const ok = await copyText(code);
      if (ok) {
        showToast(`Code ${code} copied!`, 'success');
      } else {
        showToast('Could not copy the code. Select it and copy manually.', 'error');
      }
      return;
    }

    if (button.dataset.action === 'delete') {
      await handleDeleteShare(code, button);
    }
  });

  async function handleClearAll() {
    if (clearBusy) return;
    if (myShares.length === 0) {
      showToast('There are no shares to clear.', 'info');
      return;
    }

    clearBusy = true;
    clearSharesBtn.disabled = true;
    clearSharesBtn.textContent = 'Clearing…';

    const remaining = [];
    let deletedCount = 0;
    let expiredCount = 0;
    let failedCount = 0;

    for (const entry of myShares.slice()) {
      if (isShareExpired(entry)) {
        expiredCount += 1;
        continue;
      }
      if (!entry.creatorToken) {
        remaining.push(entry);
        failedCount += 1;
        continue;
      }

      try {
        const response = await fetch(`/api/share/${encodeURIComponent(entry.code)}`, {
          method: 'DELETE',
          headers: { 'x-creator-token': entry.creatorToken, Accept: 'application/json' }
        });
        if (response.ok) deletedCount += 1;
        else if (response.status === 404) expiredCount += 1;
        else {
          remaining.push(entry);
          failedCount += 1;
        }
      } catch (err) {
        remaining.push(entry);
        failedCount += 1;
      }
    }

    myShares = remaining;
    saveMyShares();
    clearBusy = false;
    clearSharesBtn.textContent = 'Clear all';
    renderMyShares();

    const goneCount = deletedCount + expiredCount;
    if (failedCount === 0 && goneCount === 0) {
      showToast('Nothing to clear.', 'info');
    } else if (failedCount === 0) {
      showToast(`Cleared ${goneCount} share${goneCount === 1 ? '' : 's'}.`, 'success');
    } else if (goneCount > 0) {
      showToast(
        `Removed ${goneCount} share${goneCount === 1 ? '' : 's'}, but ${failedCount} could not be deleted and stay in your list.`,
        'error'
      );
    } else {
      showToast(
        `Could not delete ${failedCount} share${failedCount === 1 ? '' : 's'}. They stay in your list.`,
        'error'
      );
    }
  }

  clearSharesBtn.addEventListener('click', handleClearAll);

  // -------------------------------------------------------------------------
  // Recent codes (localStorage: dropcode_recent_codes)
  // -------------------------------------------------------------------------

  function loadRecentCodes() {
    try {
      const raw = window.localStorage.getItem(RECENT_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];

      const out = [];
      for (const item of parsed) {
        let code = '';
        let openedAt = Date.now();
        if (typeof item === 'string') {
          code = sanitizeCodePart(item);
        } else if (item && typeof item === 'object') {
          code = sanitizeCodePart(item.code);
          const time = typeof item.openedAt === 'number' ? item.openedAt : Date.parse(item.openedAt);
          if (Number.isFinite(time)) openedAt = time;
        }
        code = code.slice(0, 4);
        if (code.length === 4 && !out.some((existing) => existing.code === code)) {
          out.push({ code, openedAt });
        }
        if (out.length >= 5) break;
      }
      return out;
    } catch (err) {
      return [];
    }
  }

  function saveRecentCodes() {
    try {
      window.localStorage.setItem(RECENT_KEY, JSON.stringify(recentCodeList));
    } catch (err) {
      // Ignore storage quota / privacy-mode failures.
    }
  }

  function formatRecentTime(openedAt) {
    const diff = Date.now() - openedAt;
    if (!Number.isFinite(diff)) return '';
    if (diff < 60000) return 'just now';
    const minutes = Math.floor(diff / 60000);
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'Yesterday';
    return `${days}d ago`;
  }

  function addRecentCode(code) {
    const clean = sanitizeCodePart(code).slice(0, 4);
    if (clean.length !== 4) return;
    recentCodeList = [
      { code: clean, openedAt: Date.now() },
      ...recentCodeList.filter((item) => item.code !== clean)
    ].slice(0, 5);
    saveRecentCodes();
    renderRecentCodes();
  }

  function renderRecentCodes() {
    if (!recentCodes) return;
    recentCodes.textContent = '';

    if (recentCodeList.length === 0) {
      const empty = document.createElement('span');
      empty.className = 'recent-empty';
      empty.textContent = 'No recent codes yet — anything you open will show up here.';
      recentCodes.appendChild(empty);
      return;
    }

    recentCodeList.forEach((item) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'recent-chip';
      chip.dataset.code = item.code;
      chip.title = `Open ${item.code} again`;

      const codeEl = document.createElement('strong');
      codeEl.textContent = item.code;

      const timeEl = document.createElement('span');
      timeEl.dataset.openedAt = String(item.openedAt);
      timeEl.textContent = formatRecentTime(item.openedAt);

      chip.append(codeEl, timeEl);
      chip.addEventListener('click', () => {
        hidePasswordForm();
        fillCode(item.code);
        openShare();
      });
      recentCodes.appendChild(chip);
    });
  }

  function refreshRecentLabels() {
    if (!recentCodes) return;
    recentCodes.querySelectorAll('.recent-chip span[data-opened-at]').forEach((span) => {
      span.textContent = formatRecentTime(Number(span.dataset.openedAt));
    });
  }

  // -------------------------------------------------------------------------
  // Info toasts, storage sync, clock and init
  // -------------------------------------------------------------------------

  const INFO_MESSAGES = {
    api: 'DropCode API: POST /api/share/text creates a text share, POST /api/share/file/init then /api/share/file/complete creates a file share, GET /api/share/:code opens it, POST /api/share/:code/unlock opens protected shares, and DELETE /api/share/:code removes your share. See README.md for the full reference.',
    github: 'DropCode is a small Node.js + Express app with no build step, deployed on Vercel with Supabase for the database and file storage. The frontend lives in public/ and the backend in src/.',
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
      myShares = loadMyShares();
      renderMyShares();
    }
    if (event.key === null || event.key === RECENT_KEY) {
      recentCodeList = loadRecentCodes();
      renderRecentCodes();
    }
  });

  let clockTicks = 0;

  function tick() {
    updateSuccessCountdown();
    updateReceivedCountdown();

    clockTicks += 1;
    if (clockTicks % 10 === 0) refreshRecentLabels();
    if (clockTicks % 30 === 0 && !clearBusy && !mySharesList.querySelector('button:disabled')) {
      myShares = loadMyShares();
      renderMyShares();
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
  myShares = loadMyShares();
  recentCodeList = loadRecentCodes();
  renderRecentCodes();
  renderMyShares();

  const sampleUrl = `${window.location.origin}/?code=${SAMPLE_CODE}`;
  if (sampleLink) sampleLink.textContent = sampleUrl;
  drawQr(sampleQrCanvas, sampleUrl);

  resetSendForm();

  window.setInterval(tick, 1000);
  initFromUrl();
})();
