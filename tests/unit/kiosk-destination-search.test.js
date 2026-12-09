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
  let directionChangeHandler;
  const fromRadio = {
    value: 'from',
    addEventListener(event, handler) {
      if (event === 'change') directionChangeHandler = handler;
    },
  };
  const locationHeading = { textContent: '' };
  const locationLabel = { textContent: '' };
  const selectedLabel = {
    textContent: '',
  };
  const pickerButton = {
    dataset: {
      label: 'A-D',
      groupKey: 'ad',
      groupLabel: 'A-D',
    },
    classList: {
      toggle() {},
    },
    addEventListener(event, handler) {
      if (event === 'click') pickerButtonHandler = handler;
    },
    focus() {},
  };
  const destinationValue = { name: 'destinationLocationId', value: '' };
  const destinationPicker = {
    hidden: false,
    setAttribute() {},
  };
  const destinationList = {};
  const activeGroupLabel = { textContent: '' };
  const destinationEmpty = { hidden: true, textContent: '' };
  const form = {
    dataset: { kioskDirection: 'to' },
    addEventListener(event, handler) {
      if (event === 'submit') submitHandler = handler;
    },
    querySelectorAll() {
      return [fromRadio];
    },
  };
  const optionClickHandlers = [];
  const options = destinations.map(({ id, name, fromEligible = true }) => ({
    dataset: {
      locationId: id,
      locationName: name,
      groupKey: /^[A-D]/i.test(name) ? 'ad' : 'other',
      ...(fromEligible && { fromLocation: '' }),
    },
    hidden: false,
    classList: { toggle() {}, remove() {} },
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
      if (selector === '[data-kiosk-location-heading]') return locationHeading;
      if (selector === '[data-kiosk-location-label]') return locationLabel;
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
    locationHeading,
    locationLabel,
    options,
    selectedLabel,
    pickerButton,
    destinationPicker,
    destinationEmpty,
    clickGroup() {
      pickerButtonHandler();
    },
    switchToFrom() {
      directionChangeHandler();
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
    expect(page.destinationEmpty.textContent).toMatch(/choose a location/i);
  });

  it('switches to selecting an origin and clears the selected destination', () => {
    const page = createSearchPage([
      { id: 'bathroom', name: 'Bathroom', fromEligible: false },
      { id: 'classroom', name: 'Classroom' },
      { id: 'round-trip', name: 'Art Library', fromEligible: false },
    ]);
    page.clickGroup();
    expect(page.options.map(({ hidden }) => hidden)).toEqual([false, false, false]);
    page.clickDestination('bathroom');

    page.switchToFrom();

    expect(page.destinationValue).toEqual({ name: 'originLocationId', value: '' });
    expect(page.locationHeading.textContent).toBe('Choose where you came from');
    expect(page.locationLabel.textContent).toBe('Selected origin');
    expect(page.options.map(({ hidden }) => hidden)).toEqual([true, false, true]);
    page.clickDestination('classroom');
    expect(page.destinationValue.value).toBe('classroom');
    expect(page.submit()).toBe(false);
  });
});
