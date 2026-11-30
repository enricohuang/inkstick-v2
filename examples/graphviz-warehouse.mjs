import { diagram, renderSvg } from '@inkstick/core';

const dock = diagram('class', { direction: 'right', title: 'Warehouse dispatch' })
  .layoutEngine('graphviz')
  .class('Intake').class('Dispatch').class('Holding')
  .associate('Intake', 'Dispatch', { label: 'release a manifest' })
  .associate('Intake', 'Holding', { label: 'hold a pallet' })
  .build();
process.stdout.write(await renderSvg(dock, { renderer: process.argv[2] ?? 'inkstick' }));
