import type { Element } from '@xmldom/xmldom';
import { XmlWriter } from '../export/xml.js';
import { UmlDiagramXmiBindingIndex } from './diagram-xmi-bindings.js';
import { diagramPropertyKey, type UmlDiagramAtom, type UmlDiagramDataValue } from './diagram-resources.js';
import { diagramDefaultValue, isDiagramDataValue } from './diagram-values.js';
import { binary64Real, exactBinary64 } from './xmi-values.js';
import { nativeRealValueKey } from './properties.js';
import { childElements, xmiError, trimXmlWhitespace } from './xmi-xml.js';
import type { QualifiedMetamodelProperty, MetamodelSourceIdentity } from './metamodel-source-graph.js';
import type { DiagramXmiAddress, DiagramXmiFieldSpellings, DiagramXmiPropertyPreservation } from './diagram-xmi-types.js';
import type { SemanticDiagnostic } from './resources.js';
const X = 'http://www.omg.org/spec/XMI/20131001',
  XMLNS = 'http://www.w3.org/2000/xmlns/';
// The configured xmiName tag applies to this exact DI property. The
// inherited UML NamedElement::name keeps its own short name.
export const configuredDiagramXmiName = (p: QualifiedMetamodelProperty) =>
  diagramPropertyKey(p.identity) === 'http://www.omg.org/spec/DD/20131001/DI.xmi#Diagram-name'
    ? 'diagramName'
    : p.name;
export const diagramXmiDefault = (
  p: QualifiedMetamodelProperty,
  values: readonly UmlDiagramAtom[],
  index: UmlDiagramXmiBindingIndex,
) => {
  const d = diagramDefaultValue(p, index.catalog);
  if (!d || values.length !== 1 || d.length !== 1) return false;
  const a = values[0],
    b = d[0];
  return a && b && typeof a === 'object' && typeof b === 'object' && 'real' in a && 'real' in b
    ? nativeRealValueKey(a.real) === nativeRealValueKey(b.real)
    : JSON.stringify(a) === JSON.stringify(b);
};
export const diagramXmiScalarText = (atom: UmlDiagramAtom): string =>
  typeof atom === 'string'
    ? atom
    : typeof atom === 'boolean'
      ? String(atom)
      : 'integer' in atom
        ? atom.integer
        : 'real' in atom
          ? atom.real
          : 'unlimited' in atom
            ? '*'
            : xmiError(
                'invalid-model',
                'diagram-xmi-scalar-required',
                'The field requires a primitive or enumeration value.',
              );
export function diagramXmiScalar(
  text: string,
  p: QualifiedMetamodelProperty,
  index: UmlDiagramXmiBindingIndex,
): UmlDiagramAtom {
  const type = p.type && index.catalog.definition(p.type).definition,
    trim = trimXmlWhitespace(text);
  if (type?.kind === 'Enumeration' || (type?.kind === 'PrimitiveType' && type.id === 'String')) return text;
  if (type?.kind === 'PrimitiveType')
    switch (type.id) {
      case 'Boolean':
        if (['true', '1'].includes(trim)) return true;
        if (['false', '0'].includes(trim)) return false;
        break;
      case 'Integer':
        if (/^[+-]?\d+$/.test(trim)) return { integer: BigInt(trim).toString() };
        break;
      case 'UnlimitedNatural':
        if (trim === '*') return { unlimited: '*' };
        if (/^\+?\d+$/.test(trim)) return { integer: BigInt(trim).toString() };
        break;
      case 'Real':
        if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(trim)) {
          const exact = binary64Real(trim);
          if (exact !== undefined) return { real: exactBinary64(trim) ? trim : exact };
        }
        break;
    }
  return xmiError(
    'invalid-model',
    'diagram-xmi-primitive-value',
    'The XML lexical value does not denote the selected native primitive Type.',
    diagramPropertyKey(p.identity),
  );
}
export class DiagramXmiValueWriter {
  constructor(
    readonly index: UmlDiagramXmiBindingIndex,
    readonly writer: XmlWriter,
    readonly emit: (depth: number, line: string) => void,
    readonly preserve: (v: DiagramXmiPropertyPreservation) => void,
    readonly spellings: (v: DiagramXmiFieldSpellings) => void,
    readonly diagnostics: SemanticDiagnostic[],
    readonly lossMode: 'strict' | 'allow',
    readonly spend: () => void,
  ) {}
  scalar(
    values: readonly UmlDiagramAtom[],
    p: QualifiedMetamodelProperty,
    address: DiagramXmiAddress,
  ): readonly UmlDiagramAtom[] {
    this.spend();
    if (p.type?.ref !== 'Real') return values;
    const changed = values.some((a) => !!a && typeof a === 'object' && 'real' in a && !exactBinary64(a.real));
    if (!changed) return values;
    if (this.lossMode !== 'allow')
      xmiError(
        'migration-loss',
        'diagram-real-binary64-loss',
        'The exact native Real cannot be represented by the selected XML double mapping.',
        diagramPropertyKey(p.identity),
      );
    if (values.some((a) => !!a && typeof a === 'object' && 'real' in a && binary64Real(a.real) === undefined))
      xmiError(
        'migration-loss',
        'diagram-real-binary64-range',
        'The Real is outside the finite selected XML double range.',
      );
    this.preserve({ ...address, property: p.identity, values, reason: 'real-approximation' });
    this.diagnostics.push({
      severity: 'warning',
      category: 'migration-loss',
      code: 'diagram-real-binary64-approximation',
      path: diagramPropertyKey(p.identity),
      message: 'XML carries a binary64 approximation;typed preservation retains the original exact Real.',
      hint: 'Use strict loss mode to refuse approximation.',
    });
    return values.map((a) =>
      a && typeof a === 'object' && 'real' in a ? { real: Number(a.real).toString() } : a,
    );
  }
  data(value: UmlDiagramDataValue, tag: string, depth: number, address: DiagramXmiAddress): void {
    this.spend();
    const meta = this.index.classifierName(value.datatype);
    if (meta.kind !== 'DataType' || meta.classifier.source !== 'http://www.omg.org/spec/DD/20131001/DC.xmi')
      xmiError(
        'unsupported-capability',
        'diagram-xmi-datatype-unavailable',
        'Use one of the four selected structured DCdatatypes.',
      );
    // XMI 2.5 PTC §§7.8.4 and 7.8.7 serialize DC datatypes as structured
    // content. Their values never become referenceable XML objects.
    const scalar: Record<string, string> = { 'xmi:type': meta.qname },
      fields: DiagramXmiFieldSpellings['fields'][number][] = [],
      nested: { p: QualifiedMetamodelProperty; values: readonly UmlDiagramAtom[] }[] = [];
    for (const [raw, values] of Object.entries(value.properties)) {
      this.spend();
      const p = this.index.catalog.propertyById(raw);
      if (
        !this.index
          .features(meta.classifier)
          .some((f) => diagramPropertyKey(f.property.identity) === diagramPropertyKey(p.identity))
      )
        xmiError(
          'unsupported-capability',
          'diagram-xmi-data-field',
          'The DCvalue field is not declared on its datatype.',
        );
      fields.push({ property: p.identity, name: raw });
      if (!values.length || p.derived || diagramXmiDefault(p, values, this.index)) {
        this.preserve({
          ...address,
          property: p.identity,
          values,
          reason: !values.length ? 'empty' : p.derived ? 'derived' : 'default',
        });
        continue;
      }
      const wire = this.scalar(values, p, address);
      if (p.upper === 1 && !isDiagramDataValue(wire[0]!))
        scalar[configuredDiagramXmiName(p)] = diagramXmiScalarText(wire[0]!);
      else nested.push({ p, values: wire });
    }
    this.spellings({ ...address, fields });
    this.emit(depth, '<' + tag + this.writer.attributes(scalar, '') + '>');
    for (const { p, values } of nested)
      for (const [a, n] of values.map((a, n) => [a, n] as const)) {
        const name = configuredDiagramXmiName(p);
        if (isDiagramDataValue(a))
          this.data(a, name, depth + 1, {
            owner: address.owner,
            trail: [...address.trail, { field: diagramPropertyKey(p.identity), index: n }],
          });
        else
          this.emit(
            depth + 1,
            '<' + name + '>' + this.writer.escape(diagramXmiScalarText(a), '') + '</' + name + '>',
          );
      }
    this.emit(depth, '</' + tag + '>');
  }
}
export function diagramXmiFeature(
  index: UmlDiagramXmiBindingIndex,
  type: MetamodelSourceIdentity,
  name: string,
): QualifiedMetamodelProperty {
  const fields = index
    .features(type)
    .filter((f) => f.serialized && configuredDiagramXmiName(f.property) === name);
  if (fields.length !== 1)
    xmiError(
      'unsupported-capability',
      'diagram-xmi-property-unavailable',
      'The configured XML feature name does not select exactly one native declaration: ' + name,
    );
  return fields[0]!.property;
}
export function readDiagramXmiData(
  element: Element,
  index: UmlDiagramXmiBindingIndex,
  expected: MetamodelSourceIdentity | undefined,
  readType: (e: Element, expected?: MetamodelSourceIdentity) => MetamodelSourceIdentity,
  spend: () => void,
): UmlDiagramDataValue {
  spend();
  const datatype = readType(element, expected),
    properties: Record<string, UmlDiagramAtom[]> = {};
  if (
    index.classifierName(datatype).kind !== 'DataType' ||
    datatype.source !== 'http://www.omg.org/spec/DD/20131001/DC.xmi'
  )
    xmiError(
      'unsupported-capability',
      'diagram-xmi-datatype-unavailable',
      'The XML value is not a selected structured DCdatatype.',
    );
  if (element.hasAttributeNS(X, 'id'))
    xmiError(
      'invalid-model',
      'diagram-xmi-data-identity',
      'Structured datatype values do not have object identity.',
    );
  if (
    Array.from(element.childNodes).some(
      (n) => (n.nodeType === 3 || n.nodeType === 4) && n.nodeValue && trimXmlWhitespace(n.nodeValue),
    )
  )
    xmiError(
      'malformed-transport',
      'diagram-xmi-data-text',
      'A structured value cannot carry unmapped text.',
    );
  for (const a of Array.from(element.attributes)) {
    if (a.namespaceURI === XMLNS || (a.namespaceURI === X && a.localName === 'type')) continue;
    if (a.namespaceURI)
      xmiError(
        'unsupported-capability',
        'diagram-xmi-data-attribute',
        'DCvalue has an unsupported namespaced attribute.',
      );
    const p = diagramXmiFeature(index, datatype, a.name);
    if (p.upper !== 1)
      xmiError(
        'malformed-transport',
        'diagram-xmi-data-multivalue-attribute',
        'Repeated data values require XML elements.',
      );
    properties[diagramPropertyKey(p.identity)] = [diagramXmiScalar(a.value, p, index)];
  }
  for (const child of childElements(element)) {
    if (child.namespaceURI)
      xmiError(
        'unsupported-capability',
        'diagram-xmi-property-namespace',
        'Structured value properties are unqualified.',
      );
    const p = diagramXmiFeature(index, datatype, child.localName ?? child.tagName),
      key = diagramPropertyKey(p.identity),
      kind = p.type && index.catalog.definition(p.type).definition.kind;
    properties[key] ??= [];
    if (kind === 'DataType') properties[key]!.push(readDiagramXmiData(child, index, p.type, readType, spend));
    else {
      if (childElements(child).length || child.attributes.length)
        xmiError(
          'malformed-transport',
          'diagram-xmi-data-value',
          'A primitive value cannot contain attributes or nested elements.',
        );
      properties[key]!.push(diagramXmiScalar(child.textContent ?? '', p, index));
    }
  }
  return { datatype, properties };
}
