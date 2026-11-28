import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { svgToLatex } from '@inkstick/core';

const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">
  <title>Warehouse traffic pattern</title>
  <rect x="14" y="16" width="164" height="106" fill="#ffd000"/>
  <g opacity=".6">
    <rect x="40" y="34" width="74" height="56" fill="#ee2200"/>
    <rect x="78" y="55" width="69" height="45" fill="#0033ff"/>
  </g>
  <path d="M21 92C50 3 130 3 170 92" fill="none" stroke="#008800" stroke-width="3"/>
</svg>`;
const output = process.argv[2] ?? 'output/tex-media';
const drawing = svgToLatex(artwork);
await mkdir(output, { recursive: true });
await writeFile(join(output, 'traffic.tex'), drawing.tex);
for (const asset of drawing.assets) {
  const file = join(output, asset.path);
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, asset.data);
}
process.stdout.write(JSON.stringify(drawing.fallbacks) + '\n');
