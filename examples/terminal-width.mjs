import { terminalWidth } from '@inkstick/core';

const captions = ['Depot', '貨物', 'e\u0301', '👩‍💻'];
for (const caption of captions) {
  const width = terminalWidth(caption);
  console.log(`${caption}\t${width} ${width === 1 ? 'cell' : 'cells'}`);
}
