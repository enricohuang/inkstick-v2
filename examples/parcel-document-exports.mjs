import { exportScxmlDocuments, iterateDocumentExports, planDocumentExports } from '@inkstick/core';
import { parcelDocumentSet } from './parcel-document-set.mjs';

const set = parcelDocumentSet();
if (process.argv.includes('--scxml')) {
  const [statechart] = await exportScxmlDocuments(set, { document: 'lifecycle', profile: 'statechart' });
  process.stdout.write(statechart.xml);
} else if (process.argv.includes('--svg')) {
  for await (const image of iterateDocumentExports(set, { document: 'structure' })) {
    process.stdout.write(image.svg);
  }
} else {
  console.log(JSON.stringify([...planDocumentExports(set).descriptors()], null, 2));
}
