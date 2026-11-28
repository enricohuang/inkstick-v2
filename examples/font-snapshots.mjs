import { readFile } from 'node:fs/promises';
import { fontFamily, FontsSchema } from '@inkstick/core';

const source = new URL('../assets/fonts/Kalam-Regular.ttf', import.meta.url);
const notice = new URL('../assets/fonts/OFL.txt', import.meta.url);
const fonts = FontsSchema.parse({
  Review: fontFamily([await readFile(source)], {
    source: 'Kalam, bundled with Inkstick',
    license: await readFile(notice, 'utf8'),
  }),
});
console.log(JSON.stringify(fonts, null, 2));
