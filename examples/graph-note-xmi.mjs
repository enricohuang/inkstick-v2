import { diagram, exportXmi } from '@inkstick/core';

export function dispatchComments() {
  return diagram('component', { title: 'Dispatch review', textFormat: 'creole' })
    .node('component', 'Intake', 'Intake')
    .node('component', 'Billing', 'Billing')
    .note('Audit', 'Retain **one** copy per dispatch.')
    .note('Window', 'Review monthly.')
    .connect('Intake', 'Billing', 'dependency')
    .connect('Audit', 'Intake', 'annotation')
    .connect('Billing', 'Audit', 'annotation')
    .connect('Window', 'Audit', 'annotation');
}

if (process.argv.includes('--xml')) {
  const dialect = process.argv[process.argv.indexOf('--xml') + 1];
  process.stdout.write(exportXmi(dispatchComments(), { dialect }).xml);
}
