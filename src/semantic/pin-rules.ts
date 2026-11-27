/** UML 2.5.1 §16.14.33 defines these flags for all native Pins. */
export function nativePinFlagRule(rule: 'control_pins' | 'not_unique', scalar: (field: string) => unknown): boolean {
  if (rule === 'not_unique') return scalar('isUnique') === false;
  return scalar('isControl') !== true || scalar('isControlType') === true;
}
