import { diagram, renderSvg } from '@inkstick/core';

const model = diagram('class', { direction: 'right', layoutOptions: { nodeSpacing: 28, rankSpacing: 110 } })
  .class('Dispatch').class('Pallet').class('Crate')
  .associate('Dispatch', 'Pallet').associate('Dispatch', 'Crate').build();
process.stdout.write(await renderSvg(model, { renderer: process.argv[2] === 'excalidraw' ? 'excalidraw' : 'inkstick' }));
