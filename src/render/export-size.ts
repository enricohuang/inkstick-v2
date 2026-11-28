import type { ExportOptions } from '../model.js';
import { svgDimensionAttributes } from './svg-viewport.js';

/** Uniform model zoom and density map the measured scene to integer pixels. */
export interface ExportLayout {
  logicalWidth: number;
  logicalHeight: number;
  width: number;
  height: number;
  factor: number;
  dpi: number;
  viewBox: { width: number; height: number };
}

export function resolveExportSize(options: ExportOptions | undefined, width: number, height: number): ExportLayout {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0)
    throw new RangeError('Logical export dimensions must be finite and positive.');
  const logicalWidth = Math.ceil(width), logicalHeight = Math.ceil(height);
  const scale = options?.scale, dpi = options?.dpi ?? 96;
  const zoom = typeof scale === 'number' ? scale : scale ? Math.min(
    scale.maxFactor ?? 4,
    scale.width === undefined ? Infinity : scale.width / logicalWidth,
    scale.height === undefined ? Infinity : scale.height / logicalHeight,
  ) : 1;
  const factor = zoom * (dpi / 96);
  // Snap only arithmetic noise next to an integer. Rounding adds capacity
  // to the viewBox while keeping the same horizontal and vertical scale.
  const pixels = (value: number) =>
    Math.max(1, Math.ceil(value - Math.min(1e-9, Number.EPSILON * Math.max(1, value) * 4)));
  const outputWidth = pixels(logicalWidth * factor), outputHeight = pixels(logicalHeight * factor);
  const viewBox = { width: outputWidth / factor, height: outputHeight / factor };
  if (!Number.isFinite(factor) || factor <= 0 || !Number.isSafeInteger(outputWidth) ||
      !Number.isSafeInteger(outputHeight) || !Number.isFinite(viewBox.width) || !Number.isFinite(viewBox.height))
    throw new RangeError('Export dimensions must be finite positive safe integers. Use a finite factor/DPI or fit dimensions that produce a representable SVG viewport.');
  return { logicalWidth, logicalHeight, width: outputWidth, height: outputHeight, factor, dpi, viewBox };
}

export function sizeExport<T extends { svg: string; width: number; height: number }>(
  image: T, options: ExportOptions | undefined,
): T & { export?: ExportLayout } {
  const responsive = options?.svg?.dimensionStyle === false;
  const resized = options?.scale !== undefined || options?.dpi !== undefined;
  if (!resized && !responsive) return image;
  const size = resized ? resolveExportSize(options, image.width, image.height) : undefined;
  const { width, height } = size ?? image;
  const attributes = svgDimensionAttributes(width, height, responsive);
  const density = options?.dpi === undefined ? '' : ` data-export-dpi="${options.dpi}"`;
  // Resolve physical sizing first. A responsive outer viewport can then
  // defer CSS sizing without discarding the measured scale or density.
  const svg = image.svg.replace(/^(<svg\b[^>]*?) width="[^"]*" height="[^"]*" viewBox="([^"]*)"/,
    (_whole, start: string, originalViewBox: string) => {
      const viewBox = size ? `0 0 ${size.viewBox.width} ${size.viewBox.height}` : originalViewBox;
      return `${start} ${attributes} viewBox="${viewBox}"${density}`;
    });
  return { ...image, svg, width, height, ...(size && { export: size }) };
}
