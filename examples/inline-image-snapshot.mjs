import { inlineImage, ImagesSchema, svgToPng } from '@inkstick/core';

const icon = `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="6">
  <path d="M1 1h6v4H1z" fill="#2a6b8c"/>
</svg>`;
const png = inlineImage(svgToPng(icon));
const vector = inlineImage(icon);
console.log(JSON.stringify(ImagesSchema.parse({ 'dock.png': png, 'dock.svg': vector }), null, 2));
