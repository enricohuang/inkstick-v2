import type { UmlModelElement } from './resources.js';
/** Enforce the derived union flags in UML 2.5.1 §9.9.17.8. */
export function nativeDerivedUnionFlagFailures(
  element: UmlModelElement,
): readonly { field: 'isReadOnly' | 'isDerived'; code: string; message: string }[] {
  if (element.properties.isDerivedUnion?.[0] !== true) return [];
  const failures: { field: 'isReadOnly' | 'isDerived'; code: string; message: string }[] = [];
  if (element.properties.isReadOnly?.[0] !== true)
    failures.push({
      field: 'isReadOnly',
      code: 'Property-derived_union_is_read_only',
      message: 'A derived union Property must be read only.',
    });
  if (element.properties.isDerived?.[0] !== true)
    failures.push({
      field: 'isDerived',
      code: 'Property-derived_union_is_derived',
      message: 'A derived union Property must be derived.',
    });
  return failures;
}
