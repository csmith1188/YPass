import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const searchScript = readFileSync(
  new URL('../../public/js/kiosk-destination-search.js', import.meta.url),
  'utf8',
);

function createSearchPage(destinations) {
  let pickerButtonHandler;
  let submitHandler;
  const selectedLabel = {
    textContent: '',
  };
  const pickerButton = {
    dataset: {
      label: 'A-D',
      groupKey: 'ad',
      groupLabel: 'A-D',
    },
    validationMessage: '',
    classList: {
      toggle() {},
    },
    addEventListener(event, handler) {
      if (event === 'click') pickerButtonHandler = handler;
    },
    setCustomValidity(message) {
      this.validationMessage = message;
    },
    reportValidity() {},
  };
  const destinationValue = { value: '' };
  const destinationPicker = {
    hidden: false,
    setAttribute() {},
  };
  const destinationList = {};
  const activeGroupLabel = { textContent: '' };
  const destinationEmpty = { hidden: true, textContent: '' };
  const form = {
    addEventListener(event, handler) {
      if (event === 'submit') submitHandler = handler;
    },
  };
  let optionClickHandlers = [];
  const options = destinations.map(({ id, name, teacher = '' }) => ({
    dataset: {
      locationId: id,
      locationName: name,
      locationTeacher: teacher,
      group: name.charAt(0).toUpperCase(),
    },
    hidden: false,
    classList: { toggle() {} },
    setAttribute() {},
    addEventListener(event, handler) {
      if (event === 'click') {
        optionClickHandlers.push({ option: this, handler });
      }
    },
  }));

  const pickerButtons = [pickerButton];
  const document = {
    querySelector(selector) {
      if (selector === '[data-destination-selected-label]') return selectedLabel;
      if (selector === '[data-destination-value]') return destinationValue;
      if (selector === '[data-destination-picker]') return destinationPicker;
      if (selector === '[data-destination-list]') return destinationList;
      if (selector === '[data-destination-active-group]') return activeGroupLabel;
      if (selector === '[data-destination-empty]') return destinationEmpty;
      return null;
    },
    querySelectorAll(selector) {
      if (selector === '[data-destination-group-button]') return pickerButtons;
      if (selector === '[data-destination-option]') return options;
      return [];
    },
  };
  pickerButton.closest = () => form;

  runInNewContext(searchScript, { document });
  return {
    destinationValue,
    selectedLabel,
    pickerButton,
    destinationPicker,
    destinationEmpty,
    clickGroup() {
      pickerButtonHandler();
    },
    clickDestination(locationId) {
      const entry = optionClickHandlers.find(
        ({ option }) => option.dataset.locationId === locationId,
      );
      entry?.handler();
    },
    submit() {
      let prevented = false;
      submitHandler({
        preventDefault() {
          prevented = true;
        },
      });
      return prevented;
    },
  };
}

describe('kiosk destination picker', () => {
  it('shows no locations until a letter group is selected', () => {
    const page = createSearchPage([{ id: 'library-id', name: 'Library', teacher: 'Jordan Lee' }]);

    expect(page.destinationEmpty.hidden).toBe(false);
    expect(page.destinationEmpty.textContent).toMatch(/no locations/i);
  });

  it('opens the destination list for a selected letter group', () => {
    const page = createSearchPage([{ id: 'library-id', name: 'Library', teacher: 'Jordan Lee' }]);

    page.clickGroup();

    expect(page.destinationPicker.hidden).toBe(false);
  });

  it('selects a destination and stores the location id', () => {
    const page = createSearchPage([
      { id: 'library-id', name: 'Library', teacher: 'Jordan Lee' },
      { id: 'office-id', name: 'Main Office', teacher: 'Taylor Morgan' },
    ]);

    page.clickDestination('library-id');

    expect(page.destinationValue.value).toBe('library-id');
    expect(page.selectedLabel.textContent).toBe('Library');
    expect(page.submit()).toBe(false);
  });

  it('requires selecting a destination before submission', () => {
    const page = createSearchPage([{ id: 'library-id', name: 'Library', teacher: 'Jordan Lee' }]);

    expect(page.destinationValue.value).toBe('');
    expect(page.submit()).toBe(true);
    expect(page.pickerButton.validationMessage).toMatch(/choose a destination location/i);
  });
});
