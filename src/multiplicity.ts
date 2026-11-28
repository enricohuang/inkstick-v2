import { defaultUmlVersion, getUmlBackend, type SupportedUmlVersion } from './uml.js';

/** Decimal strings preserve arbitrary-size bounds and serialize without BigInt loss. */
export interface MultiplicityRange { lower: string; upper: string | '*'; }
export type MultiplicityResult =
  | { ok: true; ranges: MultiplicityRange[] }
  | { ok: false; reason: 'syntax' | 'range' | 'zero'; message: string };

/**
 * UML 1.5 §3.44 describes disjoint range sets. UML 2.5.1 §7.5.4
 * defines the interval spelling for a MultiplicityElement.
 * Keep each decimal bound exact and keep gaps between native ranges.
 */
export function parseMultiplicity(value: string, umlVersion: SupportedUmlVersion = defaultUmlVersion): MultiplicityResult {
  const rules = getUmlBackend(umlVersion).rules;
  if (!rules.associationMultiplicity.test(value)) return { ok: false, reason: 'syntax', message: rules.multiplicityMode === 'range-set'
    ? 'Use nonnegative integer ranges, for example "0..1,3..5".'
    : 'Use one UML 2 interval, for example "1", "0..1", or "1..*". Disjoint ranges need an explicit constraint.' };
  const ranges = value.split(',').map(part => {
    const [lower, upper] = part.trim().split(/\s*\.\.\s*/);
    return lower === '*' ? { lower: '0', upper: '*' } : { lower: BigInt(lower!).toString(), upper: upper === '*' ? '*' : BigInt(upper ?? lower!).toString() };
  });
  if (ranges.some(r => r.upper !== '*' && BigInt(r.lower) > BigInt(r.upper))) return { ok: false, reason: 'range', message: 'Multiplicity lower bound exceeds its upper bound.' };
  if (!rules.zeroMultiplicity && ranges.every(r => r.upper === '0')) return { ok: false, reason: 'zero', message: 'UML 1.x treats a zero-only multiplicity as meaningless; use a range allowing an instance.' };
  return { ok: true, ranges };
}

/** Membership is checked against every native range, so gaps such as 2 are retained. */
export function multiplicityContains(value: string, cardinality: string | number | bigint, umlVersion: SupportedUmlVersion = defaultUmlVersion): boolean {
  if ((typeof cardinality === 'number' && !Number.isSafeInteger(cardinality)) || !/^\d+$/.test(String(cardinality))) throw new RangeError('Use a nonnegative integer; large cardinalities require a decimal string or bigint.');
  const parsed = parseMultiplicity(value, umlVersion);
  if (!parsed.ok) throw new RangeError(parsed.message);
  const count = BigInt(cardinality);
  return parsed.ranges.some(r => count >= BigInt(r.lower) && (r.upper === '*' || count <= BigInt(r.upper)));
}
