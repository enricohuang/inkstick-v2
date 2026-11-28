import { parseDocumentSet } from '../dist/index.js';

const source = '@startuml\nclass Pending';
const options = {
  sourceName: 'diagrams/dispatch.ink',
  configurations: [{
    id: 'setup/envelopes.cfg',
    source: `@startuml(id=SUMMARY) summary
class Dispatch
@enduml
@startuml(id=HANDOFF) handoff
Desk -> Courier : Prepared
@enduml`,
  }],
};
console.log(JSON.stringify(parseDocumentSet(source, options), null, 2));
