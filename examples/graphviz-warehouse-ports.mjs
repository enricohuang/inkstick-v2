import { diagram, renderSvg } from '@inkstick/core';

const dock = diagram('composite-structure', { direction: 'right' }).layoutEngine('graphviz')
  .part('Scanner','Scanner',{ ports: [{ id: 'dispatch', side: 'east', label: 'pallet release' }] })
  .part('Printer','Printer',{ ports: [{ id: 'receive', side: 'west', label: 'manifest intake' }] })
  .connect('Scanner.dispatch','Printer.receive','connector',{ label: 'release manifest' }).build();
process.stdout.write(await renderSvg(dock,{ renderer: process.argv[2] ?? 'inkstick' }));
