import { RECENT_KEY, $ } from '../../shared/config.js';
import { sanitizeCodePart } from '../../shared/format.js';

const recentCodes = $('#recentCodes');

let recentCodeList = [];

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
      document.dispatchEvent(new CustomEvent('recent-selected', { detail: item.code }));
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

function refreshRecentCodes() {
  recentCodeList = loadRecentCodes();
  renderRecentCodes();
}

export { addRecentCode, refreshRecentLabels, refreshRecentCodes };
