import { colorHex } from '../colors.js';
import { hoverRules } from './svg-browser-style.js';

/** PlantUML SVG, “pathHoverColor”, feeds a CSS stroke without changing the
 * static paint. Selectors Level 4 §§9.1 and 9.4 cover pointer hover and
 * keyboard focus. Qualify by the root's color so inline SVGs can coexist.
 * https://plantuml.com/svg
 * https://www.w3.org/TR/selectors-4/#useraction-pseudos */
export function applySvgHoverPaint(svg: string, value: string | undefined): string {
  if (value === undefined) return svg;
  const color = colorHex(value);
  if (!color) return svg;
  const style = `<style data-inkstick-hover-style="true">${hoverRules(color)}</style>`;
  return svg.replace(/^<svg\b[^>]*>/, opening => `${opening.slice(0, -1)} data-inkstick-hover="${color}">${style}`);
}
