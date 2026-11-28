import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { diagram, documentSet, parseDocumentSet } from '@inkstick/core';

export function parcelDocumentSet() {
  const structure = diagram('class', { title: 'Parcel types' })
    .class('Locker', 'Parcel locker')
    .class('Ticket', 'Collection ticket')
    .associate('Locker', 'Ticket', { label: 'issues' });
  const lifecycle = diagram('state', { title: 'Locker lifecycle' })
    .initial()
    .state('Locker', 'Locked')
    .state('Open', 'Open')
    .connect('start', 'Locker', 'transition')
    .connect('Locker', 'Open', 'transition', { trigger: 'scan' });
  return parseDocumentSet(documentSet({ name: 'Parcel pickup' })
    .document('structure', structure, { outputName: 'parcel-types' })
    .document('lifecycle', lifecycle, { outputName: 'locker-lifecycle' }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const set = process.argv.includes('--text')
    ? parseDocumentSet(await readFile(new URL('parcel-document-set.puml', import.meta.url), 'utf8'))
    : parcelDocumentSet();
  console.log(JSON.stringify(set, null, 2));
}
