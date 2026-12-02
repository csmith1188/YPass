const selectedLabel = document.querySelector('[data-destination-selected-label]');
const destinationValue = document.querySelector('[data-destination-value]');
const destinationPicker = document.querySelector('[data-destination-picker]');
const destinationList = document.querySelector('[data-destination-list]');
const groupButtons = Array.from(document.querySelectorAll('[data-destination-group-button]'));
const destinationOptions = Array.from(document.querySelectorAll('[data-destination-option]'));
const activeGroupLabel = document.querySelector('[data-destination-active-group]');
const destinationEmpty = document.querySelector('[data-destination-empty]');

if (
  groupButtons.length &&
  destinationValue &&
  destinationList &&
  destinationPicker &&
  destinationEmpty &&
  selectedLabel
) {
  const destinationForm = groupButtons[0].closest('form');
  let activeGroupKey = '';

  destinationOptions.forEach((option) => {
    option.hidden = true;
  });
  destinationEmpty.hidden = false;
  destinationEmpty.textContent = 'No locations. Select a letter group.';
  destinationPicker.hidden = false;

  const filterGroup = (groupKey) => {
    let matchCount = 0;

    destinationOptions.forEach((option) => {
      const matches = option.dataset.groupKey === groupKey;
      option.hidden = !matches;
      if (matches) matchCount += 1;
    });

    destinationEmpty.hidden = matchCount > 0;
    if (!destinationEmpty.hidden) {
      destinationEmpty.textContent = 'No locations in this letter group.';
    }
    destinationPicker.hidden = false;
  };

  groupButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const groupKey = button.dataset.groupKey;
      const groupLabel = button.dataset.groupLabel || groupKey;
      activeGroupKey = groupKey;
      if (activeGroupLabel) activeGroupLabel.textContent = groupLabel;
      button.setCustomValidity('');
      filterGroup(groupKey);

      groupButtons.forEach((groupButton) => {
        const selected = groupButton === button;
        groupButton.classList.toggle('selected', selected);
      });
    });
  });

  destinationOptions.forEach((option) => {
    option.addEventListener('click', () => {
      destinationValue.value = option.dataset.locationId;
      selectedLabel.textContent = option.dataset.locationName;
      destinationPicker.hidden = true;
      groupButtons.forEach((button) => {
        button.setCustomValidity('');
      });
      destinationOptions.forEach((item) => {
        const selected = item === option;
        item.classList.toggle('selected', selected);
        item.setAttribute('aria-selected', String(selected));
      });

      const optionGroupKey = option.dataset.groupKey;
      groupButtons.forEach((button) => {
        const inGroup = button.dataset.groupKey === optionGroupKey;
        button.classList.toggle('selected', inGroup);
      });
      activeGroupKey = optionGroupKey;
    });
  });

  destinationForm?.addEventListener('submit', (event) => {
    if (destinationValue.value) return;

    const targetButton =
      groupButtons.find((button) => button.dataset.groupKey === activeGroupKey) || groupButtons[0];
    targetButton.setCustomValidity('Choose a destination location from the letter groups.');
    event.preventDefault();
    targetButton.reportValidity();
  });
}
