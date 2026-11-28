import { svgToPdf } from '@inkstick/core';

const page = `<svg xmlns="http://www.w3.org/2000/svg" width="170" height="110" font-family="Kalam">
  <rect width="170" height="110" fill="white"/>
  <path d="M 16 60 H 155" stroke="#345d77" stroke-width="4" stroke-linecap="round" stroke-dasharray="0 7"/>
  <text x="18" y="42" font-size="20" fill="#142d38" stroke="#c1d8df" stroke-width="3" paint-order="stroke fill">Parcel ready</text>
  <text x="18" y="92" font-size="16" font-family="Inkstick Mono">Bay 19</text>
</svg>`;
process.stdout.write(await svgToPdf(page));
