import { createMemoryIncludeResolver, extractDiagramMetadata, renderDocuments } from '@inkstick/core';

const source = [
  '@startuml(id=intake) intake', '!include_once shared.ink', 'class Ticket', 'Locker -- Ticket', '@enduml',
  '@startuml(id=review) review', '!include_once shared.ink', 'class Receipt', 'Locker -- Receipt', '@enduml',
].join('\n');

const include = createMemoryIncludeResolver({ 'shared.ink': 'class Locker' });
const views = await renderDocuments(source, { preprocess: { include }, metadata: true });
console.log(JSON.stringify(views.map(view => ({
  name: view.artifact.fileName, metadata: extractDiagramMetadata(view.svg),
})), null, 2));
