import { diagram, renderSvg } from '@inkstick/core';

const archive = diagram('component', { title: 'Archive a signed receipt', seed: 23 })
  .component('Archive', 'Receipt archive')
  .interface('Repository', 'Receipt repository')
  .implement('Archive', 'Repository', { id: 'archive-contract', label: 'stores the receipt' })
  .build();

process.stdout.write(process.argv.includes('--model')
  ? JSON.stringify(archive, null, 2) + '\n' : await renderSvg(archive));
