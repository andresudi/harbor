/** Copies text to the clipboard without throwing when permissions or APIs are unavailable. */
export async function copyText(text) {
  try {
    if (navigator?.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to legacy textarea fallback when clipboard API is blocked.
  }
  if (typeof document === 'undefined' || !document.body) return false;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  field.style.pointerEvents = 'none';
  document.body.append(field);
  field.select();
  let ok = false;
  try {
    ok = Boolean(document.execCommand?.('copy'));
  } catch {
    ok = false;
  } finally {
    field.remove();
  }
  return ok;
}
