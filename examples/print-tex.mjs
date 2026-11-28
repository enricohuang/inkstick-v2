import { render, svgToLatex } from '@inkstick/core';

const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
const preamble = !process.argv.includes('--picture');
const input = 'class Receipt {\n+ total: Money\n}';
const drawing = await render(input, { renderer, metadata: true });
process.stdout.write(svgToLatex(drawing.svg, { preamble }).tex);
