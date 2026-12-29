import { STORAGE_KEY, EXPIRY_LABELS, $ } from '../../shared/config.js';
import { icon } from '../../shared/icons.js';
import { showToast } from '../../shared/toast.js';
import { copyText } from '../../shared/clipboard.js';
import { formatBytes, sanitizeCodePart } from '../../shared/format.js';
import { requestShare } from '../../shared/api.js';

const mySharesList = $('#mySharesList');
const navSharesCount = $('#navSharesCount');
const clearSharesBtn = $('#clearSharesBtn');

let clearBusy = false;

let myShares = [];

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
    const response = await requestShare(encodeURIComponent(code), {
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
      const response = await requestShare(encodeURIComponent(entry.code), {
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

function refreshMyShares() {
  myShares = loadMyShares();
  renderMyShares();
}

export { mySharesList, clearBusy, myShares, addMyShare, syncMyShareViews, refreshMyShares };
