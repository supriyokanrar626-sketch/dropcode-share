import { IMAGE_PREVIEW_TYPES, AUTO_LANGS, LANG_INFO, $, scrollBehavior } from '../../shared/config.js';
import { icon } from '../../shared/icons.js';
import { showToast } from '../../shared/toast.js';
import { copyText } from '../../shared/clipboard.js';
import { formatBytes, formatCountdown, byteLength } from '../../shared/format.js';
import { shareUrl } from '../../shared/api.js';
import { fillCode } from './codeInput.js';

const receivedEmpty = $('#receivedEmpty');
const receivedPanel = $('#receivedPanel');
const receivedContent = $('#receivedContent');

let lastReceived = null;

const FILE_ILLUSTRATION = '<svg class="file-illustration" viewBox="0 0 48 56" aria-hidden="true"><path d="M9 5h19l11 11v35H9z" fill="#fffdf8" stroke="#1e1e27" stroke-width="2.4" stroke-linejoin="round"/><path d="M28 5v11h11" fill="#e9e2ff" stroke="#1e1e27" stroke-width="2.4" stroke-linejoin="round"/><path d="M16 28h16M16 35h16M16 42h10" fill="none" stroke="#1e1e27" stroke-width="2.2" stroke-linecap="round"/></svg>';

function handleOpenedShare(code, data) {
  const entry = {
    code: data.code || code,
    data,
    receivedAt: Date.now()
  };
  lastReceived = entry;
  fillCode(entry.code);
  document.dispatchEvent(new CustomEvent('share-opened', { detail: entry }));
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
    const downloadUrl = shareUrl(`${encodeURIComponent(code)}/download?token=${encodeURIComponent(data.accessToken || '')}`);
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
    const savedName = entry.savedName;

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

export { handleOpenedShare, updateReceivedCountdown };
