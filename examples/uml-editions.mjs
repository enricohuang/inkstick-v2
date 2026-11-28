import { diagram, documentSet, multiplicityContains, parseDocumentSet, renderDocuments } from '@inkstick/core';

const original = diagram('class', { umlVersion: '1.5', title: 'Legacy allocation' })
  .class('Locker', 'Parcel locker')
  .class('Parcel')
  .associate('Locker', 'Parcel', { targetMultiplicity: '0..1,3..5' });
const current = diagram('class', { umlVersion: '2.5.1', title: 'Current allocation' })
  .class('Locker', 'Parcel locker')
  .class('Parcel')
  .associate('Locker', 'Parcel', { targetMultiplicity: '0..5' });

const set = parseDocumentSet(documentSet()
  .document('legacy', original).document('current', current));
if (process.argv.includes('--svg')) {
  const [image] = await renderDocuments(set, { document: 'legacy' });
  process.stdout.write(image.svg);
} else {
  for (const { diagram } of set.documents) {
    const multiplicity = diagram.edges[0].targetMultiplicity;
    console.log(`UML ${diagram.umlVersion} permits two parcels: ${multiplicityContains(multiplicity, 2, diagram.umlVersion)}`);
  }
}
