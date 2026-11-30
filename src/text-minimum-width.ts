import type { StyleSelector } from './model.js';
import { descriptionShapes } from './description-shapes.js';

export const flatMinimumWidth = /^skinparam(?:locked)?\s+(class)?minClassWidth(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;

/** PlantUML “Layout Engines and Options”, minClassWidth. The public
 * numeric examples in MIT 1.2026.8 retain ASCII digits and decimal points,
 * even when a sign or punctuation is present. Canonical JSON stays numeric.
 * https://plantuml.com/layout-engines */
export function readMinimumWidth(value: string) {
  const digits = value.replace(/[^0-9.]/g,'');
  const number = Number(digits);
  const fallback = digits.length === 0 || !Number.isFinite(number);
  const width = fallback ? 0 : number;
  return { width, fallback, normalized: String(width) !== value };
}

type BoxSelector = Omit<StyleSelector,'target'> & ({target:'node'} | {target:'participant'});
const boxTargets: BoxSelector[] = [
  {target:'node',notation:'classifier-box'}, {target:'node',notation:'object-map'},
  ...descriptionShapes.map(descriptionShape=>({target:'node' as const,descriptionShape})),
  {target:'participant'},
  {target:'node',kind:'action',diagram:'activity'}, {target:'node',kind:'process',diagram:'flowchart'},
];

export function sourceMinimumWidthTargets(stereotype?: string): BoxSelector[] {
  return boxTargets.map(target=>({...target,cascade:'source-order',...(stereotype&&{stereotype})}));
}
