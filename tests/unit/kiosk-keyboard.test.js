import { describe, expect, it, vi } from 'vitest';
import { preventKioskShiftEnter } from '../../public/js/kiosk-keyboard.js';

describe('kiosk keyboard handling', () => {
  it('prevents Shift+Enter from submitting a kiosk form', () => {
    const event = {
      key: 'Enter',
      shiftKey: true,
      preventDefault: vi.fn(),
    };

    expect(preventKioskShiftEnter(event)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledOnce();
  });

  it('leaves plain Enter available for barcode submission', () => {
    const event = {
      key: 'Enter',
      shiftKey: false,
      preventDefault: vi.fn(),
    };

    expect(preventKioskShiftEnter(event)).toBe(false);
    expect(event.preventDefault).not.toHaveBeenCalled();
  });
});
