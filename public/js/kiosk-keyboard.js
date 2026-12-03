export function preventKioskShiftEnter(event) {
  if (event.key !== 'Enter' || !event.shiftKey) return false;
  event.preventDefault();
  return true;
}

if (typeof globalThis.document !== 'undefined') {
  globalThis.document.addEventListener('keydown', (event) => {
    if (
      !event.target?.closest?.(
        '.kiosk-page form.kiosk-form input:not([type="hidden"]), .kiosk-page form.kiosk-form textarea',
      )
    ) {
      return;
    }
    preventKioskShiftEnter(event);
  });
}
