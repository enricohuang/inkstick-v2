import { checkImageFreshness, createRenderFingerprint, parseText, renderSvg, svgToPng, withRenderFingerprint } from '@inkstick/core';

const source = 'Desk -> Locker: Scan ticket\nLocker --> Desk: Ready';
const model = parseText(source);
const options = { renderer: 'excalidraw', format: 'png', scale: 2 };
const svg = await renderSvg(model, { renderer: options.renderer, metadata: true });
const stamped = withRenderFingerprint(svg, createRenderFingerprint(model, options));
const png = svgToPng(stamped, { scale: options.scale });
console.log(JSON.stringify(checkImageFreshness(png, model, options), null, 2));
