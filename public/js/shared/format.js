function formatBytes(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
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

function sanitizeCodePart(value) {
  return String(value == null ? '' : value).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export { formatBytes, setButtonLoading, byteLength, formatCountdown, sanitizeCodePart };
