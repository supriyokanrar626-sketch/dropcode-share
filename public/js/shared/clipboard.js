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

export { copyText };
