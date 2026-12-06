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
  const active = document.activeElement;
  const host = active?.closest?.('dialog') ?? document.body;
  const field = document.createElement('textarea');
  field.value = text;
  field.setAttribute('readonly', '');
  field.style.position = 'fixed';
  field.style.opacity = '0';
  field.style.pointerEvents = 'none';
  host.append(field);
  field.select();
  let ok = false;
  try {
    ok = Boolean(document.execCommand?.('copy'));
  } catch {
    ok = false;
  } finally {
    field.remove();
    if (active?.isConnected && typeof active.focus === 'function') {
      active.focus({ preventScroll: true });
    }
  }
  return ok;
}
