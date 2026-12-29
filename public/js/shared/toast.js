import { $ } from './config.js';

const toastEl = $('#toast');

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

export { showToast };
