import { describe, expect, it, vi } from 'vitest';
import { applyKioskKey, preventKioskShiftEnter } from '../../public/js/kiosk-keyboard.js';

describe('kiosk keyboard handling', () => {
  it('enters and corrects a student ID without a scanner', () => {
    const input = { value: '', maxLength: 64 };
    for (const key of ['0', '1', '2', 'Backspace', '3']) applyKioskKey(input, key);
    expect(input.value).toBe('013');
    applyKioskKey(input, 'Clear');
    expect(input.value).toBe('');
  });

  it('respects the ID length limit and pending approval lock', () => {
    const input = { value: '123', maxLength: 3 };
    applyKioskKey(input, '4');
    expect(input.value).toBe('123');
    input.readOnly = true;
    applyKioskKey(input, 'Clear');
    expect(input.value).toBe('123');
  });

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
