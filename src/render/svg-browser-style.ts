import type { Element } from '@xmldom/xmldom';

const interaction = 'data-inkstick-interactive';
const graphScope = `svg[${interaction}]`;
const sequenceScope = `svg[${interaction}="sequence"]`;
const pin = '[data-svg-pin]';

export const graphFocusRules = `${graphScope} [data-svg-dimmed="true"]{opacity:0.3}` +
  `${graphScope} [data-svg-focus-node]{cursor:pointer}` +
  `${graphScope} [data-svg-focus-node]:focus-visible{outline:2px solid currentColor;outline-offset:3px}`;

export const sequenceFollowRules = `${sequenceScope} ${pin}{opacity:0;cursor:pointer}` +
  `${sequenceScope}:hover ${pin},${sequenceScope} ${pin}:focus-visible,${sequenceScope} ${pin}[aria-pressed="true"]{opacity:1}`;

export function hoverRules(color: string): string {
  const scope = `svg[data-inkstick-hover="${color}"]`;
  const path = 'path[stroke]:not([stroke="none"]):not([stroke="transparent"])';
  return `${scope} ${path}:hover,${scope} a:focus-visible ${path}{stroke:${color}}`;
}

/** Selectors Level 4 §§9.1 and 9.4 describe browser action states.
 * Passive readers consume the initial measured SVG. Match the emitted
 * rule text and its owning root so unrelated CSS still gets validated.
 * https://www.w3.org/TR/selectors-4/#useraction-pseudos */
export function isBrowserStyle(style: Element): boolean {
  const parent = style.parentNode;
  if (parent?.nodeType !== 1 || (parent as Element).localName !== 'svg') return false;
  const root = parent as Element;
  const family = root.getAttribute(interaction), css = style.textContent;
  if (family && css === (family === 'sequence' ? sequenceFollowRules : graphFocusRules)) return true;
  const color = root.getAttribute('data-inkstick-hover');
  return Boolean(color && /^#[a-f\d]{6}(?:[a-f\d]{2})?$/i.test(color) && css === hoverRules(color));
}
