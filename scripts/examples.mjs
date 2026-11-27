import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { render, rendererNames, svgToPng } from '@inkstick/core';

const examples = ['class', 'component', 'object', 'package', 'sequence'];
const args = process.argv.slice(2);
if (args.includes('--list')) {
  console.log(examples.join('\n'));
  process.exit(0);
}
const selected = args.length ? [...new Set(args)] : examples;
for (const name of selected) {
  if (!examples.includes(name)) throw new Error(`Unknown example "${name}". Use npm run examples -- --list.`);
}
const output = new URL('../output/gallery/', import.meta.url);
await mkdir(output, { recursive: true });
for (const name of selected) {
  const source = await readFile(new URL(`../examples/${name}.ink`, import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const { svg } = await render(source, { renderer });
    const file = `${name}-${renderer}`;
    await writeFile(new URL(`${file}.svg`, output), svg);
    await writeFile(new URL(`${file}.png`, output), svgToPng(svg));
    console.log(`output/gallery/${file}.{svg,png}`);
  }
}
