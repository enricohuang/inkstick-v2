import { SemanticDataError } from './resources.js';
export interface PropertyRedefinitionTraits {
  readonly lower: string;
  readonly derived: boolean;
  readonly composite: boolean;
}
/** The UML 2.5 and 2.5.1 Property bodies compare lowerBound in both
 * bounds guards. UML 2.2 additionally requires preserved derivation. */
export function propertyRedefinitionConsistent(
  version: string,
  redefined: PropertyRedefinitionTraits,
  redefining: PropertyRedefinitionTraits,
  typeConforms: boolean,
): boolean {
  const fail = (code: string, message: string): never => {
    throw new SemanticDataError([
      {
        severity: 'error',
        category: code.includes('version') ? 'unsupported-capability' : 'malformed-transport',
        code,
        path: '',
        message,
        hint: 'Select2.2,2.5or2.5.1 and concrete native scalar traits;no other-version formula is substituted.',
      },
    ]);
  };
  if (!['2.2', '2.5', '2.5.1'].includes(version))
    fail('property-redefinition-version-unavailable', 'No exact predicate is bound for ' + version + '.');
  for (const p of [redefined, redefining])
    if (
      !/^(0|[1-9][0-9]*)$/.test(p.lower) ||
      typeof p.derived !== 'boolean' ||
      typeof p.composite !== 'boolean'
    )
      fail(
        'property-redefinition-traits-invalid',
        'Concrete nonnegative lower bounds and Boolean characteristics are required.',
      );
  if (typeof typeConforms !== 'boolean')
    fail('property-redefinition-traits-invalid', 'Type conformance must be a checked Boolean.');
  const a = BigInt(redefined.lower),
    b = BigInt(redefining.lower);
  return (
    typeConforms &&
    b >= a &&
    b <= a &&
    (version !== '2.2' || !redefined.derived || redefining.derived) &&
    (!redefined.composite || redefining.composite)
  );
}
