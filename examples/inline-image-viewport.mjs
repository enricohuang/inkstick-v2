import { imageFootprint, imageReference, inlineImage, svgToPng } from '@inkstick/core';

const artwork = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5 4"><path d="M0 0h5v4H0z" fill="#2a6b8c"/></svg>';
const reference = imageReference('img:"dock map.png"{scale=0.5}');
const raster = inlineImage(svgToPng(artwork));
const vector = inlineImage(artwork);
console.log(JSON.stringify({ reference, raster: imageFootprint(raster, reference), vector: imageFootprint(vector, reference) }, null, 2));
