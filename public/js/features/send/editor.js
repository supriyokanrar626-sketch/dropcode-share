import { $ } from '../../shared/config.js';
import { dropZone, fileInput, selectedFileEl, selectedFile } from './filePicker.js';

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

const shareNameInput = $('#shareNameInput');

let activeTab = 'text';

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

const shareNames = { text: '', code: '', file: '', image: '' };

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

export { sendText, activeTab, isTextMode, syncFilePane, setActiveTab, shareNameInput, shareNames, currentShareName, syncEditorName, updateEditorGutter, sendCard };
