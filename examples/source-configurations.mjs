import { compileText, parseText } from '../dist/index.js';

const source = `@startuml
$record("North office")
Desk --> Analyst : Still $operation
@enduml`;
const options = {
  sourceName: 'diagrams/handoff.ink',
  configurations: [
    { id: 'setup/defaults.cfg', source: '!$operation ?= "Prepared"' },
    { id: 'setup/messages.cfg', source: '!procedure $record($recipient)\nAnalyst -> Desk : $operation for $recipient\n!endprocedure' },
  ],
};
const compiled = compileText(source, options);
if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
console.log(JSON.stringify({ diagram: parseText(source, options), eventSource: compiled.sourceMap['events.0'] }, null, 2));
