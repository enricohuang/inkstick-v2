import { pathToFileURL } from 'node:url';
import { diagram, exportXmi } from '@inkstick/core';

export function lockerDrawing() {
  return diagram('state', { title: 'Locker state transitions' })
    .initial()
    .state('active', 'Available for pickup', { container: true })
    .within('active', builder => builder.region('cabinet', 'Cabinet')
      .within('cabinet', region => region.state('closed', 'Closed').state('open', 'Open')))
    .final('done')
    .connect('start', 'active')
    .connect('closed', 'open', 'transition', { id: 'unlock', trigger: 'code.entered', guard: 'code = ticket', effect: 'raise latch' })
    .connect('open', 'done', 'transition', { id: 'collected', trigger: 'package.removed' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = exportXmi(lockerDrawing(), { dialect: process.argv.includes('--argo') ? 'argo' : 'star' });
  process.stdout.write(result.xml);
}
