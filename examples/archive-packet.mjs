import { readFile } from 'node:fs/promises';
import { createMemoryLibraryResolver, parseDocumentSet } from '@inkstick/core';

const zip = new URL('./archive-library/dispatch.zip', import.meta.url);
const library = createMemoryLibraryResolver({ 'dispatch.zip': await readFile(zip) });
const source = `@startuml(id=intake) intake
!import dispatch.zip
!include dispatch/route.ink
@enduml
@startuml(id=review) review
!include dispatch/labels.ink
class Reviewer
Reviewer -- Label
@enduml`;
const packet = parseDocumentSet(source, { library });
console.log(JSON.stringify(packet, null, 2));
