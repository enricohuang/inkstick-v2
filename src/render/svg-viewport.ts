const numeric = '[\\d.eE+-]+';

export function svgPhysicalViewport(svg: string): { width: number; height: number } {
  const root = svg.match(/<svg\b[^>]*>/)?.[0] ?? '';
  const value = (name: string) => Number(root.match(new RegExp(`(?:^|\\s)${name}="(${numeric})(?:px)?"`))?.[1]);
  const width = value('width');
  const height = value('height');
  const viewBox = root.match(/\bviewBox="\s*([\d.eE+-]+)[ ,]+([\d.eE+-]+)[ ,]+([\d.eE+-]+)[ ,]+([\d.eE+-]+)\s*"/);
  return {
    width: Number.isFinite(width) ? width : Number(viewBox?.[3]),
    height: Number.isFinite(height) ? height : Number(viewBox?.[4]),
  };
}
