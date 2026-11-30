import { combineSourceCatalogs, createMemorySourceCatalog, parseText } from '@inkstick/core';

const build = (source, version) => createMemorySourceCatalog({ standardLibraries: {
  dispatch: { version, modules: { 'record.puml': source } },
} });
const regional = build('class "Dispatch review" as Review', '1.3');
const common = build('class "Common review" as Review', '1.0');
const catalog = combineSourceCatalogs(regional, common);
const model = parseText('!include <dispatch/record>\nclass Parcel\nParcel --> Review', { include: catalog.include });
process.stdout.write(JSON.stringify(model, null, 2) + '\n');
