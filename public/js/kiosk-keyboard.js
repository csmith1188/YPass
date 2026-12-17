export function applyKioskKey(input, key) {
  if (input.readOnly || input.disabled) return;
  if (key === 'Clear') input.value = '';
  else if (key === 'Backspace') input.value = input.value.slice(0, -1);
  else if (/^[0-9]$/.test(key) && input.value.length < input.maxLength) input.value += key;
}

export function preventKioskShiftEnter(event) {
  if (event.key !== 'Enter' || !event.shiftKey) return false;
  event.preventDefault();
  return true;
}

if (typeof globalThis.document !== 'undefined') {
  const form = globalThis.document.querySelector('.kiosk-scan-form');
  const input = form?.elements.studentNumber;
  const keypad = form?.querySelector('.kiosk-keypad');
  if (keypad && input) {
    keypad.hidden = false;
    keypad.addEventListener('click', (event) => {
      const button = event.target.closest('[data-kiosk-key]');
      if (button) applyKioskKey(input, button.dataset.kioskKey);
    });
    keypad.addEventListener('toggle', () => {
      if (!keypad.open) input.focus();
    });
  }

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
