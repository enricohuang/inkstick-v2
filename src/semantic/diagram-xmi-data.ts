import type { Element } from '@xmldom/xmldom';
import { XmlWriter } from '../export/xml.js';
import { parseUmlDiagramAtom, diagramPropertyKey, type UmlDiagramDataValue } from './diagram-resources.js';
import { isDiagramDataValue, inspectUmlDiagramDataValue } from './diagram-values.js';
import { UmlDiagramXmiBindingIndex } from './diagram-xmi-bindings.js';
import { DiagramXmiWork, requireDiagramXmiProfile, umlDiagramXmiProfile } from './diagram-xmi-options.js';
import { DiagramXmiValueWriter, readDiagramXmiData } from './diagram-xmi-values.js';
import { immutableData } from './immutable.js';
import type { MetamodelSourceIdentity } from './metamodel-source-graph.js';
import { SemanticDataError } from './resources.js';
import type { NativeXmiLimits } from './xmi-types.js';
import { childElements, parseNativeXml, trimXmlWhitespace, xmiError, xmiLimits, xmlSource } from './xmi-xml.js';

const X = 'http://www.omg.org/spec/XMI/20131001';
const XSI = 'http://www.w3.org/2001/XMLSchema-instance';

export function exportUmlDiagramDataXmi(
  input: unknown,
  options: { readonly profile: typeof umlDiagramXmiProfile; readonly limits?: Partial<NativeXmiLimits> },
): string {
  requireDiagramXmiProfile(options?.profile);
  const atom = parseUmlDiagramAtom(input);
  if (!isDiagramDataValue(atom))
    xmiError('malformed-transport', 'diagram-xmi-data-required', 'Select a structured DCvalue.');
  const checked = inspectUmlDiagramDataValue(atom);
  if (checked.diagnostics.length) throw new SemanticDataError(checked.diagnostics);
  const bindings = new UmlDiagramXmiBindingIndex(),
    limits = xmiLimits(options.limits),
    writer = new XmlWriter({
      format: 'DCvalue XMI',
      maxBytes: limits.maxBytes,
      maxDepth: limits.maxDepth,
      invalid: (p) => xmiError('migration-loss', 'diagram-xml-string', 'Invalid XML String.', p),
    }),
    emit = (d: number, s: string) => writer.emit(d, s),
    data = new DiagramXmiValueWriter(
      bindings,
      writer,
      emit,
      () => {},
      () => {},
      [],
      'strict',
      () => {},
    ),
    meta = bindings.classifierName(atom.datatype);
  emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  emit(
    0,
    '<xmi:XMI' +
      writer.attributes(
        {
          'xmlns:xmi': X,
          'xmlns:xsi': XSI,
          ...Object.fromEntries(bindings.namespaces.map((n) => ['xmlns:' + n.prefix, n.namespace])),
        },
        '',
      ) +
      '>',
  );
  data.data(atom, meta.qname, 1, { owner: { resource: 'urn:inkstick:dc-value', ref: 'value' }, trail: [] });
  emit(0, '</xmi:XMI>');
  return writer.toString();
}
export function importUmlDiagramDataXmi(
  xml: string,
  options: {
    readonly profile: typeof umlDiagramXmiProfile;
    readonly limits?: Partial<NativeXmiLimits>;
    readonly sourceName?: string;
    readonly maxSteps?: number;
  },
): UmlDiagramDataValue {
  requireDiagramXmiProfile(options?.profile);
  const limits = xmiLimits(options.limits),
    work = new DiagramXmiWork(options.maxSteps),
    bindings = new UmlDiagramXmiBindingIndex({ maxSteps: work.max }),
    name = options.sourceName ?? '<DCvalue>',
    parsed = parseNativeXml(xml, name, limits),
    root = parsed.document.documentElement!,
    children = root.namespaceURI === X && root.localName === 'XMI' ? childElements(root) : [root];
  if (children.length !== 1)
    xmiError('malformed-transport', 'diagram-xmi-data-root', 'Select exactly one structured DCvalue.');
  const value = children[0]!,
    type = (e: Element, expected?: MetamodelSourceIdentity) => {
      work.spend();
      const raw = e.getAttributeNS(X, 'type');
      if (raw === null && expected) return expected;
      if (raw !== null) {
        const parts = trimXmlWhitespace(raw).split(':');
        if (parts.length > 2)
          xmiError('malformed-transport', 'diagram-xmi-type-name', 'A type annotation must be a QName.');
        const actual = bindings.resolveClassifier(
          e.lookupNamespaceURI(parts.length === 2 ? parts[0]! : null) ?? '',
          parts.at(-1)!,
        );
        if (expected && diagramPropertyKey(actual) !== diagramPropertyKey(expected))
          xmiError(
            'invalid-model',
            'diagram-xmi-type-conformance',
            'A DCvalue does not have its required datatype.',
          );
        return actual;
      }
      return bindings.resolveClassifier(e.namespaceURI ?? '', e.localName ?? e.tagName);
    };
  try {
    const datum = readDiagramXmiData(value, bindings, undefined, type, work.spend),
      checked = inspectUmlDiagramDataValue(datum);
    if (checked.diagnostics.length) throw new SemanticDataError(checked.diagnostics);
    return immutableData(datum);
  } catch (error) {
    if (!(error instanceof SemanticDataError)) throw error;
    throw new SemanticDataError(
      error.diagnostics.map((d) => ({
        ...d,
        source: d.source ?? xmlSource(xml, name, parsed.spans.get(value)!.start),
      })),
    );
  }
}
