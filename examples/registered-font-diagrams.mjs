import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { diagram, fontFamily, parseText } from '@inkstick/core';

async function reviewFonts() {
  const font = new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url);
  const license = new URL('../assets/fonts/Mono-OFL.txt', import.meta.url);
  return {
    Editorial: fontFamily([await readFile(font)], { license: await readFile(license,'utf8') }),
  };
}

export async function registeredClassExample() {
  return diagram('class', {
    fonts: await reviewFonts(),
    fontAliases: { 'Review Heading': 'Editorial' },
    textFormat: 'creole',
    title: 'Inspection register',
    titleStyle: { text: { font: 'Review Heading' } },
  }).class('Register', 'Inspection register', { attributes: ['id: String', '<font:Editorial>batch: R107</font>'] })
    .class('Receipt').connect('Register','Receipt','association').build();
}

export async function registeredSequenceExample() {
  return diagram('sequence', {
    fonts: await reviewFonts(), textFormat: 'creole', title: 'Check a batch',
  }).participant('Desk','Dispatch desk').participant('Register','Inspection register')
    .message('Desk','Register','Check <font:Editorial>R107</font>')
    .message('Register','Desk','Recorded',{kind:'reply'}).build();
}

export async function registeredInlineExample() {
  const source = await readFile(new URL('./registered-font-inline.ink', import.meta.url), 'utf8');
  return parseText(source, { fonts: await reviewFonts() });
}

export async function registeredDocumentExample() {
  const source = await readFile(new URL('./registered-font-document.ink', import.meta.url), 'utf8');
  return parseText(source, { fonts: await reviewFonts() });
}

export async function registeredClassifierExample(captured = true) {
  return diagram('class', {
    title: 'Dispatch cards',
    ...(captured && { fonts: await reviewFonts() }),
    fontAliases: { 'Register face': captured ? 'Editorial' : 'mono' },
    styleRules: [
      { selector: { target: 'node-header', stereotype: 'register' }, style: { text: { font: 'Register face', size: 24 } } },
      { selector: { target: 'node-member' }, style: { text: { font: 'Register face' } } },
      { selector: { target: 'node-stereotype' }, style: { text: { color: '#285d83' } } },
    ],
  }).class('Card', 'Dispatch card', {
    stereotypes: [{ name: 'register', label: 'Record' }],
    attributes: [{ name: 'batch', type: 'String', static: true }],
    operations: [{ name: 'confirm', parameters: ['seal: String'] }],
  }).class('Seal').connect('Card', 'Seal', 'association').build();
}

export async function registeredQualifierExample() {
  return diagram('class', {
    title: 'Find a delivery route', fonts: await reviewFonts(), direction: 'right',
    styleRules: [{ selector: { target: 'qualifier', id: 'Depot' }, style: { text: { font: 'Editorial', size: 20 } } }],
  }).class('Depot').class('Route').connect('Depot', 'Route', 'association', {
    id: 'routes', label: 'matches', sourceQualifiers: [{ name: 'bay', type: 'BayCode' }],
    targetQualifierLabel: 'dispatch window', targetQualifierTextStyle: { font: 'mono', alignment: 'center' },
  }).build();
}

export async function registeredClassifierSourceExample() {
  const source = await readFile(new URL('./registered-font-classifier.ink', import.meta.url), 'utf8');
  return parseText(source, { fonts: await reviewFonts() });
}

export async function registeredClassifierStyleExample() {
  const source = await readFile(new URL('./registered-font-classifier-style.ink', import.meta.url), 'utf8');
  return parseText(source, { fonts: await reviewFonts() });
}

export async function registeredRelationshipExample() {
  return diagram('class', {
    title: 'Release handoff', direction: 'right', fonts: await reviewFonts(),
    styleRules: [{ selector: { target: 'edge', kind: 'directed-association' }, style: { text: { font: 'Editorial', size: 23 } } }],
  }).class('Release').class('Receipt').connect('Release', 'Receipt', 'directed-association', {
    label: 'signs receipt', labelDirection: 'target', style: { text: { color: '#294f82' } },
    sourceRole: 'issuer', targetEndLabels: { primary: '1', secondary: 'signed copy' },
  }).build();
}

export async function registeredRelationshipSourceExample() {
  const source = await readFile(new URL('./registered-font-relationship.ink', import.meta.url), 'utf8');
  return parseText(source, { fonts: await reviewFonts() });
}

export async function registeredPortExample() {
  return diagram('composite-structure', {
    title: 'Parcel sorting channels', direction: 'right', fonts: await reviewFonts(), textFormat: 'creole',
    styleRules: [{ selector: { target: 'port', kind: 'port' }, style: { text: { size: 16 } } }],
  }).component('Collector', 'Scanner', { ports: [{ id: 'scan', label: '<font:Editorial>checked parcel</font>' }] })
    .component('Sorter', 'Sorter', { ports: [{ id: 'intake', side: 'west', style: { text: { color: '#294f82' } } }] })
    .within('Sorter', view => view.part('Reader', 'Barcode reader', { ports: [{ id: 'inbound', side: 'west' }] }))
    .connect('Collector.scan', 'Sorter.intake', 'connector')
    .connect('Sorter.intake', 'Reader.inbound', 'delegation').build();
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const kind = process.argv[2] ?? 'class';
  const examples = new Map([
    ['class',registeredClassExample],['sequence',registeredSequenceExample],
    ['inline',registeredInlineExample],['document',registeredDocumentExample],
    ['classifier',registeredClassifierExample],['classifier-bundled',() => registeredClassifierExample(false)],
    ['qualifier',registeredQualifierExample],['classifier-source',registeredClassifierSourceExample],
    ['classifier-style',registeredClassifierStyleExample],
    ['relationship',registeredRelationshipExample],
    ['relationship-source',registeredRelationshipSourceExample],
    ['port',registeredPortExample],
  ]);
  const renderModel = examples.get(kind);
  if (!renderModel) throw new Error('Use one of these examples: ' + [...examples.keys()].join(', ') + '.');
  console.log(JSON.stringify(await renderModel(),null,2));
}
