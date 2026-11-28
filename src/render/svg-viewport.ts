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
