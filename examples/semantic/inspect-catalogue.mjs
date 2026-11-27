import { inspectNativeDocument } from '@inkstick/core';
import { catalogueTemplateWorkspace } from './catalogue-template-view.mjs';
import { catalogueRef } from './catalogue-template-transfer.mjs';

const report = inspectNativeDocument(catalogueTemplateWorkspace(), {
  templateTransfers: [catalogueRef('BookBinding')],
  classifierCompositions: [catalogueRef('BookCatalogue')],
});
if (process.argv.includes('--json')) {
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
} else {
  console.log('Catalogue workspace:', report.status);
  if (report.model) {
    for (const facet of report.model.facets) console.log(facet.id, facet.status);
    console.log('Selected template transfers:', report.model.templateTransfers?.length ?? 0);
  }
}
if (report.status === 'rejected') process.exitCode = 1;
