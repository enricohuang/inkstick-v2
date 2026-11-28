import { pathToFileURL } from 'node:url';
import { diagram, renderSvg } from '@inkstick/core';

export function legacyActivity() {
  return diagram('activity', { umlVersion: '1.5', title: 'Parcel verification' })
    .initial()
    .node('fork', 'check')
    .action('label', 'Check barcode')
    .action('weight', 'Check weight')
    .node('join', 'confirm')
    .final()
    .connect('start', 'check')
    .connect('check', 'label', 'control-flow', { guard: 'Label provided' })
    .connect('check', 'weight')
    .connect('label', 'confirm')
    .connect('weight', 'confirm')
    .connect('confirm', 'end')
    .build();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = legacyActivity();
  if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    process.stdout.write(await renderSvg(model, { renderer }));
  } else {
    console.log(JSON.stringify(model, null, 2));
  }
}
