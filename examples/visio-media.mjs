import { svgToVdx } from '@inkstick/core';

const sketch = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">
  <title>Warehouse traffic bands</title>
  <rect x="14" y="16" width="164" height="106" fill="#ffd000"/>
  <g opacity=".6">
    <rect x="40" y="34" width="74" height="56" fill="#ee2200"/>
    <rect x="78" y="55" width="69" height="45" fill="#0033ff"/>
  </g>
  <path d="M21 92 C50 3 130 3 170 92" fill="none" stroke="#008800" stroke-width="3"/>
</svg>`;
const drawing = svgToVdx(sketch, { rasterScale: 2 });
process.stderr.write(JSON.stringify(drawing.fallbacks) + '\n');
process.stdout.write(drawing.xml);
