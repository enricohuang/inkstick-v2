import { svgToEps } from '@inkstick/core';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120">
  <rect width="160" height="120" fill="white"/>
  <rect x="20" y="16" width="62" height="36" fill="#246ca680"/>
  <path d="M 15 42 H 132" stroke="#142331" stroke-width="2"/>
  <text x="24" y="74" font-family="Kalam" font-size="16">Parcel waiting</text>
</svg>`;
process.stdout.write(svgToEps(svg, { text: 'selectable' }));
