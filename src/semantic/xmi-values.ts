import { nativeDefault } from './defaults.js';
export { nativeDefault } from './defaults.js';
import { DOMImplementation } from '@xmldom/xmldom';
import type { MetamodelProperty, UmlMetamodelCatalog } from './catalog.js';
import { nativeRealValueKey } from './properties.js';
import type { UmlModelAtom } from './resources.js';

const nameDocument = new DOMImplementation().createDocument(null, 'root', null);
/** Public DOM QName validation supports Unicode without copying a parser grammar. */
export function isNativeXmlId(value: string): boolean {
  if (!value) return false;
  try {
    nameDocument.createElementNS('urn:inkstick:xml-id-check', 'n:' + value);
    return true;
  } catch {
    return false;
  }
}
export function nativeXmlIds(ids: readonly string[]): Map<string, string> {
  const plain = ids.every((id) => /^[A-Za-z_][A-Za-z0-9_.-]*$/.test(id));
  return new Map(
    ids.map((id) => [
      id,
      plain
        ? id
        : 'i_' +
          Array.from({ length: id.length }, (_, i) => id.charCodeAt(i).toString(16).padStart(4, '0')).join(
            '',
          ),
    ]),
  );
}
/** Exact decimal value of a finite IEEE754 binary64, without decimal rounding. */
export function binary64Real(lexical: string): string | undefined {
  const number = Number(lexical);
  if (!Number.isFinite(number)) return;
  if (number === 0) return '0';
  const bytes = Buffer.alloc(8);
  bytes.writeDoubleBE(number);
  const bits = bytes.readBigUInt64BE();
  const negative = bits >> 63n !== 0n,
    encoded = Number((bits >> 52n) & 2047n);
  const fraction = bits & ((1n << 52n) - 1n),
    significand = encoded ? fraction + (1n << 52n) : fraction;
  const exponent = (encoded ? encoded - 1023 : 1 - 1023) - 52;
  const coefficient =
    exponent >= 0 ? significand * 2n ** BigInt(exponent) : significand * 5n ** BigInt(-exponent);
  return (negative ? '-' : '') + coefficient.toString() + (exponent < 0 ? 'e' + exponent : '');
}
export function exactBinary64(value: string): boolean {
  const encoded = binary64Real(value);
  return encoded !== undefined && nativeRealValueKey(encoded) === nativeRealValueKey(value);
}
const primitivePrefix = 'http://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi#';
export function nativeXmiValueKind(property: MetamodelProperty, catalog: UmlMetamodelCatalog): string {
  const type = property.typeReference;
  if (type?.startsWith(primitivePrefix)) return type.slice(primitivePrefix.length);
  if (type && catalog.definitions(type).some((d) => d.kind === 'Enumeration')) return 'Enumeration';
  if (type && catalog.definitions(type).some((d) => d.kind === 'Class')) return 'Reference';
  return 'Unsupported';
}
export function isNativeDefault(
  property: MetamodelProperty,
  values: readonly UmlModelAtom[],
  catalog: UmlMetamodelCatalog,
): boolean {
  if (values.length !== 1) return false;
  const value = nativeDefault(property, catalog);
  return value !== undefined && JSON.stringify(values[0]) === JSON.stringify(value);
}
