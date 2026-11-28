import { svgToPdf } from '@inkstick/core';

const marker = color => `data:image/svg+xml;base64,${Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20">
  <defs><clipPath id="tip"><rect width="12" height="20"/></clipPath></defs>
  <rect width="20" height="20" fill="${color}" clip-path="url(#tip)"/>
</svg>`).toString('base64')}`;

const page = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100">
  <rect width="160" height="100" fill="white"/>
  <image x="12" y="14" width="44" height="44" href="${marker('#ba3d43')}"/>
  <image x="90" y="14" width="44" height="44" href="${marker('#326a95')}"/>
  <text x="72" y="83" text-anchor="middle">Pickup labels</text>
</svg>`;
process.stdout.write(await svgToPdf(page));
