import { svgToEps } from '@inkstick/core';

const scene = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100">
  <defs>
    <pattern id="storage" patternUnits="userSpaceOnUse" width="16" height="12">
      <circle cx="6" cy="4" r="2.5" fill="#336e87"/>
    </pattern>
  </defs>
  <rect width="160" height="100" fill="white"/>
  <rect x="18" y="12" width="124" height="52" fill="url(#storage)" stroke="#22353d"/>
  <text x="80" y="84" text-anchor="middle">Parcel storage</text>
</svg>`;
process.stdout.write(svgToEps(scene));
