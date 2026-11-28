import { pathToFileURL } from 'node:url';
import { diagram, renderPage, svgToPng } from '@inkstick/core';

export function dispatchGrid() {
  return diagram('class', {
    title: 'Parcel tracking types',
    direction: 'right',
    exportOptions: {
      dpi: 120,
      pages: { columns: 2, rows: 2, margin: 8, externalColor: 'lightgray', borderColor: '#468' },
    },
  })
    .class('Parcel', 'Parcel record')
    .class('Route', 'Delivery route')
    .class('Clerk', 'Dispatch clerk')
    .associate('Parcel', 'Route', { label: 'follows' })
    .depend('Clerk', 'Parcel', { label: 'records' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const number = Number(process.argv[2] ?? '1');
  const image = await renderPage(dispatchGrid(), number, {
    renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
  });
  process.stdout.write(process.argv.includes('--png') ? svgToPng(image.svg) : image.svg);
}
