import { findLabelWriters, printLabel } from './dymo-print.js';

function prepareLabel(template, name, barcode, photo) {
  const label = new DOMParser().parseFromString(template, 'application/xml');
  const objects = label.querySelectorAll('DesktopLabel > DYMOLabel LabelObjects > *');
  const fields = new Map(
    Array.from(objects, (object) => [object.querySelector('Name')?.textContent, object]),
  );
  const nameField = fields.get('NAME')?.querySelector('FormattedText TextSpan > Text');
  const barcodeField = fields.get('BARCODE')?.querySelector('Data > DataString');
  const photoField = fields.get('IMAGE')?.querySelector('Data');
  if (!nameField || !barcodeField || !photoField) {
    throw new Error('The DYMO template is missing an editable field.');
  }
  nameField.textContent = name;
  barcodeField.textContent = barcode;
  if (photo) photoField.textContent = photo;
  const xml = new XMLSerializer().serializeToString(label.documentElement);
  return `<?xml version="1.0" encoding="utf-8"?>\n${xml}`;
}

async function encodePhoto(file) {
  if (!file) return '';
  if (
    !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) ||
    file.size > 10 * 1024 * 1024
  ) {
    throw new Error('Choose a PNG, JPEG, or WebP photo up to 10 MB.');
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png').split(',')[1];
  } catch {
    throw new Error('This photo could not be opened. Choose another image.');
  } finally {
    bitmap?.close();
  }
}

const form = document.getElementById('temp-id-form');
const template = document.getElementById('temp-id-template').content.textContent.trim();
const origins = form.dataset.dymoOrigins.split(' ');
const nameInput = document.getElementById('temp-id-name');
const barcodeInput = document.getElementById('temp-id-barcode');
const photoInput = document.getElementById('temp-id-photo');
const dropZone = document.getElementById('temp-id-drop');
const printButton = document.getElementById('temp-id-print');
const printerChoice = document.getElementById('temp-id-printer-choice');
const printerInput = document.getElementById('temp-id-printer');
const status = document.getElementById('temp-id-status');
let preferredOrigin;

dropZone.addEventListener('dragover', (event) => {
  event.preventDefault();
  dropZone.classList.add('is-dragging');
});
dropZone.addEventListener('dragleave', () => dropZone.classList.remove('is-dragging'));
dropZone.addEventListener('drop', (event) => {
  event.preventDefault();
  dropZone.classList.remove('is-dragging');
  const files = event.dataTransfer.files;
  if (files.length === 1) {
    photoInput.files = files;
    status.textContent = '';
  } else {
    status.textContent = 'Drop one photo at a time.';
  }
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (printButton.disabled) return;

  const name = nameInput.value.trim();
  if (!name) {
    status.textContent = 'Enter a name.';
    nameInput.focus();
    return;
  }

  printButton.disabled = true;
  try {
    status.textContent = 'Preparing your label…';
    const barcode = barcodeInput.value;
    const photo = await encodePhoto(photoInput.files[0]);
    const label = prepareLabel(template, name, barcode, photo);

    status.textContent = 'Looking for LabelWriters…';
    const { origin, printers } = await findLabelWriters(origins, preferredOrigin).catch(() => {
      throw new Error(
        'Could not reach DYMO Connect. Start its Web Service and allow local network access if prompted.',
      );
    });
    preferredOrigin = origin;
    const selected = printerChoice.hidden ? '' : printerInput.value;
    printerInput.replaceChildren(
      new Option('Choose a LabelWriter', ''),
      ...printers.map((printer) => new Option(printer, printer)),
    );
    printerChoice.hidden = printers.length <= 1;
    if (!printers.length)
      throw new Error('No LabelWriter found. Connect and turn on your printer, then try again.');

    printerInput.value = printers.length === 1 ? printers[0] : selected;
    if (!printerInput.value) {
      status.textContent = 'Choose a LabelWriter, then click Print.';
      printerInput.focus();
      return;
    }

    status.textContent = 'Sending the label to DYMO Connect…';
    await printLabel(origin, printerInput.value, label).catch(() => {
      throw new Error(
        'DYMO Connect did not confirm the print job. Check the printer queue before trying again.',
      );
    });
    status.textContent = 'Label sent to the printer.';
  } catch (error) {
    status.textContent = error.message;
  } finally {
    printButton.disabled = false;
  }
});

printButton.disabled = false;
