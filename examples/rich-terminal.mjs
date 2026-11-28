import { diagram, renderText } from '@inkstick/core';

const manifest = [
  '= Transfer notes',
  '|=Parcel|=State|',
  '|Box 17|Loaded|',
  '|Box 18|Waiting|',
  '# Check the seal',
  '# Approve the route',
  '|_ Dispatch',
  '  |_ East bay',
].join('\n');
const model = diagram('sequence', { textFormat: 'creole', header: { text: manifest } })
  .participant('Loader').participant('Clerk').message('Loader', 'Clerk', 'Release order');
process.stdout.write((await renderText(model)).text);
