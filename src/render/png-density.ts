import { pngChunk, pngSignature, readPngChunks } from '../png-chunks.js';

/** PNG Third Edition §11.3.4.3 stores integer pixels per metre before IDAT.
 * https://www.w3.org/TR/png-3/#11pHYs */
export function withPngDensity(png: Buffer, dpi: number): Buffer {
  const pixelsPerMetre = Math.round(dpi / 0.0254);
  if (!Number.isFinite(dpi) || pixelsPerMetre < 1 || pixelsPerMetre > 0xffffffff)
    throw new RangeError('PNG DPI must be positive and representable as unsigned pixels per metre.');
  const payload = Buffer.alloc(9);
  payload.writeUInt32BE(pixelsPerMetre, 0);
  payload.writeUInt32BE(pixelsPerMetre, 4);
  payload[8] = 1;
  const output: Buffer[] = [pngSignature];
  let inserted = false;
  for (const chunk of readPngChunks(png)) {
    if (!inserted && chunk.type === 'IDAT') {
      output.push(pngChunk('pHYs', payload));
      inserted = true;
    }
    if (chunk.type !== 'pHYs') output.push(chunk.bytes);
  }
  return Buffer.concat(output);
}
