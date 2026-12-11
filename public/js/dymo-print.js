async function request(origin, command, options) {
  const response = await fetch(`${origin}/DYMO/DLS/Printing/${command}`, {
    signal: AbortSignal.timeout(10000),
    cache: 'no-store',
    ...options,
  });
  if (!response.ok) throw new Error(`DYMO ${command} returned ${response.status}`);
  const body = (await response.text()).trim();
  return body.startsWith('"') ? JSON.parse(body) : body;
}

export async function findLabelWriters(origins, preferredOrigin = origins[0]) {
  async function getLabelWriters(origin) {
    const xml = await request(origin, 'GetPrinters');
    const document = new DOMParser().parseFromString(xml, 'application/xml');
    if (document.documentElement.localName !== 'Printers') {
      throw new Error('Invalid DYMO printer list');
    }
    const printers = Array.from(document.querySelectorAll('LabelWriterPrinter > Name'))
      .map((name) => name.textContent.trim())
      .filter(Boolean);
    return { origin, printers: [...new Set(printers)] };
  }

  try {
    return await getLabelWriters(preferredOrigin);
  } catch {
    return Promise.any(origins.filter((origin) => origin !== preferredOrigin).map(getLabelWriters));
  }
}

export async function printLabel(origin, printerName, labelXml) {
  const result = await request(origin, 'PrintLabel', {
    method: 'POST',
    body: new URLSearchParams({
      printerName,
      labelXml,
      printParamsXml: '<LabelWriterPrintParams><Copies>1</Copies></LabelWriterPrintParams>',
      labelSetXml: '',
    }),
  });
  if (result && result.toLowerCase() !== 'true') throw new Error('DYMO declined the print job');
}
