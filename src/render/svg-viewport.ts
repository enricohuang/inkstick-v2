/** SVG 2 §§5.1.4 and 8.6 distinguish viewport dimensions from viewBox.
 * PlantUML SVG, “svgDimensionStyle”, omits intrinsic dimensions in the
 * responsive form. Carry measured pixels for later fixed-size consumers.
 * https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute
 * https://plantuml.com/svg */
export function svgDimensionAttributes(width: number, height: number, responsive: boolean): string {
  return responsive ? `data-svg-dimensions="responsive" data-export-width="${width}" data-export-height="${height}"`
    : `width="${width}" height="${height}"`;
}

export function isResponsiveSvg(svg: string): boolean {
  return /^<svg\b[^>]*\sdata-svg-dimensions="responsive"/.test(svg);
}

const numeric = '[\\d.eE+-]+';

export function svgPhysicalViewport(svg: string): { width: number; height: number } {
  const root = svg.match(/<svg\b[^>]*>/)?.[0] ?? '';
  const value = (name: string) => Number(root.match(new RegExp(`(?:^|\\s)${name}="(${numeric})(?:px)?"`))?.[1]);
  const width = value('width');
  const height = value('height');
  const viewBox = root.match(/\bviewBox="\s*([\d.eE+-]+)[ ,]+([\d.eE+-]+)[ ,]+([\d.eE+-]+)[ ,]+([\d.eE+-]+)\s*"/);
  return {
    width: [width, value('data-export-width'), Number(viewBox?.[3])].find(Number.isFinite) ?? NaN,
    height: [height, value('data-export-height'), Number(viewBox?.[4])].find(Number.isFinite) ?? NaN,
  };
}

/** Keep responsive SVG as authored when a file consumer needs explicit dimensions. */
export function materializeSvgDimensions(svg: string): string {
  const root = svg.match(/<svg\b[^>]*>/)?.[0];
  if (!root || !/\bdata-export-(?:width|height)=/.test(root)) return svg;
  const viewport = svgPhysicalViewport(svg);
  const attributes = (/\swidth=/.test(root) ? '' : ` width="${viewport.width}"`) +
    (/\sheight=/.test(root) ? '' : ` height="${viewport.height}"`);
  return attributes ? svg.replace(root, root.replace(/^<svg\b/, `<svg${attributes}`)) : svg;
}
