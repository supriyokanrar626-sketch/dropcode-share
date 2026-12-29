import { MAX_FILE_SIZE, $ } from '../../shared/config.js';
import { showToast } from '../../shared/toast.js';
import { formatBytes } from '../../shared/format.js';
import { sendText, activeTab, isTextMode, syncFilePane, setActiveTab } from './editor.js';

const dropZone = $('#dropZone');
const fileInput = $('#fileInput');
const selectedFileEl = $('#selectedFile');
const selectedFileName = $('#selectedFileName');
const selectedFileSize = $('#selectedFileSize');
const removeFileBtn = $('#removeFileBtn');

const sendForm = $('#sendForm');

let selectedFile = null;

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

function focusDropTarget() {
  if (activeTab === 'file' || activeTab === 'image') {
    if (selectedFile) removeFileBtn.focus();
    else dropZone.focus();
  } else {
    sendText.focus();
  }
}

export { dropZone, fileInput, selectedFileEl, selectedFile, clearSelectedFile, focusDropTarget };
