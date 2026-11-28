import { svgToLatex } from '@inkstick/core';

const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">
  <title>Loading lane marker</title>
  <defs><clipPath id="window" clip-rule="evenodd"><path d="M16 24H90V94H16ZM36 44H70V74H36Z"/></clipPath></defs>
  <rect x="10" y="10" width="100" height="100" fill="#0088aa" clip-path="url(#window)"/>
  <svg x="112" y="25" width="48" height="46" viewBox="0 0 24 23">
    <rect x="-10" y="-10" width="50" height="50" fill="#bb22aa"/>
  </svg>
  <path d="M20 220h50" transform="scale(2 .5)" stroke="#cf1123" stroke-width="8" fill="none"/>
</svg>`;
process.stdout.write(svgToLatex(artwork).tex);
