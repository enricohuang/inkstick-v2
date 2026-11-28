import { pathToFileURL } from 'node:url';
import { diagram, renderSvg } from '@inkstick/core';

export function legacyImplementation(umlVersion = '1.5') {
  return diagram('deployment', { umlVersion, title: 'Dispatch deployment' })
    .device('workstation', 'Dispatch workstation')
    .within('workstation', b => b.component('console', 'Dispatch console')
      .within('console', b => b.class('ticket', 'Dispatch ticket').artifact('binary', 'dispatch.exe')))
    .build();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = legacyImplementation();
  if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    process.stdout.write(await renderSvg(model, { renderer }));
  } else {
    console.log(JSON.stringify(model, null, 2));
  }
}
