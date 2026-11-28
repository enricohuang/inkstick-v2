import { render, svgToVdx } from '@inkstick/core';

const renderer = process.argv[2] ?? 'inkstick';
const measured = await render('class Receipt {\n+ total: Money\n}', { renderer, metadata: true });
const drawing = svgToVdx(measured.svg);
process.stdout.write(drawing.xml);
