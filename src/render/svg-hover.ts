import { colorHex } from '../colors.js';

/** PlantUML SVG, “pathHoverColor”, feeds a CSS stroke without changing the
 * static paint. Selectors Level 4 §§9.1 and 9.4 cover pointer hover and
 * keyboard focus. Qualify by the root's color so inline SVGs can coexist.
 * https://plantuml.com/svg
 * https://www.w3.org/TR/selectors-4/#useraction-pseudos */
export function applySvgHoverPaint(svg: string, value: string | undefined): string {
  if (value === undefined) return svg;
  const color = colorHex(value);
  if (!color) return svg;
  const scope = `svg[data-inkstick-hover="${color}"]`;
  const path = 'path[stroke]:not([stroke="none"]):not([stroke="transparent"])';
  const css = `${scope} ${path}:hover,${scope} a:focus-visible ${path}{stroke:${color}}`;
  const style = `<style data-inkstick-hover-style="true">${css}</style>`;
  return svg.replace(/^<svg\b[^>]*>/, opening => `${opening.slice(0, -1)} data-inkstick-hover="${color}">${style}`);
}
