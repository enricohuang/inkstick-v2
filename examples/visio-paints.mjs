import { svgToVdx } from '@inkstick/core';

const artwork = `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">
  <title>Warehouse bay sign</title>
  <defs>
    <linearGradient id="across"><stop stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient>
    <linearGradient id="down" x2="0" y2="1"><stop stop-color="#ff0000"/><stop offset="1" stop-color="#0000ff"/></linearGradient>
  </defs>
  <rect x="16" y="18" width="160" height="40" fill="url(#across)"/>
  <rect x="26" y="72" width="36" height="60" fill="url(#down)"/>
  <path d="M81 88H170" fill="none" stroke="#005500" stroke-width="3" stroke-dasharray="9 5" stroke-dashoffset="3"/>
  <path d="M81 112H170" fill="none" stroke="#005500" stroke-width="3" stroke-linecap="round" stroke-dasharray="0 9"/>
</svg>`;
process.stdout.write(svgToVdx(artwork).xml);
