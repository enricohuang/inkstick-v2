import { describeLayoutTrace,diagram,render } from '@inkstick/core';

const diagramWithTrace=diagram('class').traceLayout()
  .class('Intake').class('Dock').associate('Intake','Dock',{label:'handoff'}).build();
const {layoutTrace}=await render(diagramWithTrace);
if (!layoutTrace) throw new Error('Expected an enabled trace.');
console.log(JSON.stringify(describeLayoutTrace(layoutTrace),null,2));
