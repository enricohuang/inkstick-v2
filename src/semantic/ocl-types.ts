import { immutableData } from './immutable.js';
import {
  oclBoolean,
  oclInvalid,
  oclUnsupported,
  type NativeOclValue,
  type NativeOclScalar,
  type NativeOclType,
} from './ocl-values.js';
import type { UmlModelIdentity } from './ownership.js';
export interface NativeOclTypeHost {
  metaclass(id: UmlModelIdentity): string;
  subtype(actual: string, expected: string): boolean;
  validate(type: NativeOclType): void;
}
const type = (domain: NativeOclType['domain'], name: string): NativeOclType =>
  immutableData({ kind: 'type', domain, name });
export const standardOclTypeNames = [
  'OclAny',
  'Boolean',
  'Integer',
  'Real',
  'String',
  'OclVoid',
  'OclInvalid',
] as const;
export function nativeOclTypeOf(value: NativeOclValue, host: NativeOclTypeHost): NativeOclScalar {
  switch (value.kind) {
    case 'null':
    case 'invalid':
      return oclInvalid('OCL2.3.1type navigation on null/invalid is invalid.');
    case 'element':
      return type('metamodel', host.metaclass(value.identity));
    case 'enumeration':
      return type('metamodel', value.type);
    case 'boolean':
      return type('ocl', 'Boolean');
    case 'integer':
      return type('ocl', 'Integer');
    case 'string':
      return type('ocl', 'String');
    default:
      throw oclUnsupported(
        'ocl-generic-type-reflection-unavailable',
        'Complete collection/type-value runtime type reflection remains required.',
      );
  }
}
function conforms(actual: NativeOclType, target: NativeOclType, host: NativeOclTypeHost): boolean {
  if (target.domain === 'ocl' && target.name === 'OclAny') return true;
  if (actual.domain !== target.domain) return false;
  if (actual.name === target.name) return true;
  return actual.domain === 'metamodel'
    ? host.subtype(actual.name, target.name)
    : actual.name === 'Integer' && target.name === 'Real';
}
// OCL 2.3.1 §11.3.1 distinguishes dynamic conformance, exact type and cast.
export function nativeOclTypeOperation(
  operation: string,
  value: NativeOclValue,
  args: readonly NativeOclValue[],
  host: NativeOclTypeHost,
): NativeOclValue {
  if (operation === 'oclType') {
    if (args.length) return oclInvalid('oclType expects no arguments.');
    return nativeOclTypeOf(value, host);
  }
  if (args.length !== 1 || args[0]?.kind !== 'type')
    return oclInvalid(operation + ' requires one explicit native/OCL type literal.');
  const target = args[0];
  host.validate(target);
  if (value.kind === 'null' || value.kind === 'invalid')
    return oclInvalid('OCL2.3.1type navigation on null/invalid is invalid.');
  const actual = nativeOclTypeOf(value, host);
  if (actual.kind !== 'type') return actual;
  const matches = conforms(actual, target, host);
  if (operation === 'oclIsKindOf') return oclBoolean(matches);
  if (operation === 'oclIsTypeOf')
    return oclBoolean(actual.domain === target.domain && actual.name === target.name);
  if (!matches) return oclInvalid('The actual runtime type does not conform to this cast target.');
  return value.kind === 'element' ? immutableData({ ...value, view: target }) : value;
}
