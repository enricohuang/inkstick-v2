import { svgToEps } from '@inkstick/core';

const scene = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100">
  <defs>
    <linearGradient id="status">
      <stop offset="0" stop-color="#29546f"/>
      <stop offset="0.55" stop-color="#dcecf0"/>
      <stop offset="1" stop-color="#f8cc80"/>
    </linearGradient>
  </defs>
  <rect width="160" height="100" fill="white"/>
  <rect x="10" y="12" width="140" height="42" rx="6" fill="url(#status)" stroke="#273241"/>
  <text x="80" y="78" text-anchor="middle">Parcel ready</text>
</svg>`;
process.stdout.write(svgToEps(scene));
