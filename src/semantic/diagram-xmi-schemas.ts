import { createHash } from 'node:crypto';
import { XmlWriter } from '../export/xml.js';
import { immutableData } from './immutable.js';
import { UmlDiagramXmiBindingIndex } from './diagram-xmi-bindings.js';
import { configuredDiagramXmiName } from './diagram-xmi-values.js';
import { umlDiagramXmiProfile } from './diagram-xmi-options.js';
import type {
  MetamodelGraphEntry,
  MetamodelSourceIdentity,
  QualifiedMetamodelProperty,
} from './metamodel-source-graph.js';
import type { NativeXmiArtifact } from './xmi-artifacts.js';
import { xmiError } from './xmi-xml.js';

const XMI = 'http://www.omg.org/spec/XMI/20131001',
  XSD = 'http://www.w3.org/2001/XMLSchema';
export interface UmlDiagramXmiSchemaOptions {
  readonly profile?: string;
  readonly maxSteps?: number;
  /** Aggregate UTF-8 bytes of the eight schema files. */
  readonly maxBytes?: number;
}
export interface UmlDiagramXmiSchemaSet {
  readonly format: 'inkstick.uml-diagram-xmi-schemas';
  readonly version: 1;
  readonly profile: typeof umlDiagramXmiProfile;
  readonly files: readonly NativeXmiArtifact[];
  readonly namespaces: readonly {
    readonly source: string;
    readonly sourceSha256: string;
    readonly namespace: string;
    readonly fileName: string;
  }[];
  readonly declarations: Readonly<
    Record<'Class' | 'DataType' | 'PrimitiveType' | 'Enumeration' | 'Association', number>
  >;
  readonly policy: {
    readonly useSchemaExtensions: false;
    readonly enforceMinimumMultiplicity: false;
    readonly enforceMaximumMultiplicity: false;
    readonly serialize: 'non-derived';
    readonly childClassAndStructuredValues: 'xmi:Any';
    readonly identityRequired: false;
  };
  readonly limitations: readonly string[];
  readonly fullSchemaProductionConformance: false;
  readonly fullModelValidation: false;
  readonly fullDiagramInterchangeConformance: false;
}

/**
 * Generate the selected XMI 2.5 PTC §8.2 schema productions offline.
 * The default xmi:Any content type leaves nested Class and datatype fields
 * to the typed importer. The wrapper still checks declared top-level elements.
 */
export function generateUmlDiagramXmiSchemas(
  options: UmlDiagramXmiSchemaOptions = {},
): UmlDiagramXmiSchemaSet {
  if (options.profile !== undefined && options.profile !== umlDiagramXmiProfile)
    xmiError(
      'unsupported-capability',
      'diagram-xmi-schema-profile',
      'Schemas require the exact configured UMLDI XMI profile.',
      '/profile',
    );
  const maxSteps = options.maxSteps ?? 1000000,
    maxBytes = options.maxBytes ?? 16000000;
  for (const [name, value] of Object.entries({ maxSteps, maxBytes }))
    if (!Number.isSafeInteger(value) || value < 1)
      xmiError(
        'malformed-transport',
        'invalid-diagram-xmi-schema-budget',
        name + ' must be a positive safe integer.',
        '/options/' + name,
      );
  let steps = 0,
    bytes = 0;
  const spend = () => {
    if (++steps > maxSteps)
      xmiError(
        'inconclusive',
        'diagram-xmi-schema-budget-exhausted',
        'Schema generation exceeded its work budget.',
      );
  };
  const bindings = new UmlDiagramXmiBindingIndex({ maxSteps }),
    graph = bindings.catalog;
  const namespaces = bindings.namespaces.map((n, i) => ({
    source: n.source,
    sourceSha256: n.sourceSha256,
    namespace: n.namespace,
    fileName: 'schema-' + i + '.xsd',
  }));
  const files: NativeXmiArtifact[] = [],
    declarations = { Class: 0, DataType: 0, PrimitiveType: 0, Enumeration: 0, Association: 0 };
  const add = (fileName: string, content: string) => {
    bytes += Buffer.byteLength(content);
    if (bytes > maxBytes)
      xmiError(
        'inconclusive',
        'diagram-xmi-schema-byte-budget',
        'Schema files exceed their aggregate byte budget.',
      );
    files.push({
      fileName,
      mimeType: 'application/xml',
      content,
      encoding: 'utf8',
      bytes: Buffer.byteLength(content),
      sha256: createHash('sha256').update(content).digest('hex'),
    });
  };
  const writer = () => {
    const w = new XmlWriter({
      format: 'diagram XMI schema',
      maxBytes,
      maxDepth: 20,
      invalid: (path) =>
        xmiError(
          'unsupported-capability',
          'diagram-xmi-schema-name',
          'Source name is not XML-compatible.',
          path,
        ),
    });
    return {
      attributes: w.attributes.bind(w),
      toString: w.toString.bind(w),
      emit: (depth: number, line: string) => {
        try {
          w.emit(depth, line);
        } catch (error) {
          if (error instanceof RangeError)
            xmiError(
              'inconclusive',
              'diagram-xmi-schema-byte-budget',
              'Schema generation exceeded its byte budget.',
            );
          throw error;
        }
      },
    };
  };
  const ncname = (s: string) => {
    spend();
    if (!/^[A-Za-z_][A-Za-z_0-9.-]*$/.test(s))
      xmiError(
        'unsupported-capability',
        'diagram-xmi-schema-name',
        'Source declaration has no supported XML NCName.',
      );
    return s;
  };
  const primitive = (id: MetamodelSourceIdentity) => {
    const type = bindings.classifierName(id).schemaType;
    if (!type) return 'xs:string';
    if (
      !type.startsWith(XSD + '#') ||
      !['boolean', 'integer', 'double', 'string'].includes(type.slice(XSD.length + 1))
    )
      return xmiError(
        'unsupported-capability',
        'diagram-xmi-schema-type',
        'An unimplemented primitive schemaType must not widen to string.',
        id.source + '#' + id.ref,
      );
    return 'xs:' + type.slice(XSD.length + 1);
  };
  for (const [index, namespace] of bindings.namespaces.entries()) {
    spend();
    const w = writer(),
      emit = (depth: number, s: string) => w.emit(depth, s),
      attr = (v: Record<string, string | undefined>) => w.attributes(v, '');
    emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
    emit(
      0,
      '<xs:schema' +
        attr({
          'xmlns:xs': XSD,
          'xmlns:xmi': XMI,
          ...Object.fromEntries(bindings.namespaces.map((n) => ['xmlns:' + n.prefix, n.namespace])),
          targetNamespace: namespace.namespace,
          elementFormDefault: 'unqualified',
          attributeFormDefault: 'unqualified',
        }) +
        '>',
    );
    emit(1, '<xs:import namespace="' + XMI + '" schemaLocation="schema-xmi.xsd"/>');
    for (const other of namespaces)
      if (other.source !== namespace.source)
        emit(1, '<xs:import' + attr({ namespace: other.namespace, schemaLocation: other.fileName }) + '/>');
    const scalar = (property: QualifiedMetamodelProperty) => {
      if (!property.type)
        return xmiError(
          'unsupported-capability',
          'diagram-xmi-schema-property-type',
          'A schema property lacks a source type.',
          property.identity.ref,
        );
      const name = bindings.classifierName(property.type);
      return name.kind === 'Enumeration'
        ? name.qname
        : name.kind === 'PrimitiveType'
          ? primitive(property.type)
          : 'xmi:Any';
    };
    const fixed = (identity: boolean) => {
      if (identity) emit(2, '<xs:attribute ref="xmi:id"/>');
      emit(2, '<xs:attributeGroup ref="xmi:ObjectAttribs"/>');
    };
    const fields = (entry: MetamodelGraphEntry) => {
      const all = bindings.features(entry.identity),
        visible = all.filter((f) => f.serialized),
        seen = new Set<string>();
      emit(2, '<xs:choice minOccurs="0" maxOccurs="unbounded">');
      for (const f of visible) {
        spend();
        const name = ncname(configuredDiagramXmiName(f.property));
        if (seen.has(name))
          xmiError(
            'unsupported-capability',
            'diagram-xmi-schema-feature-collision',
            'Distinct applicable fields share ' + name + '.',
            entry.identity.ref,
          );
        seen.add(name);
        emit(3, '<xs:element' + attr({ name, type: scalar(f.property), nillable: 'true' }) + '/>');
      }
      emit(3, '<xs:element ref="xmi:Extension"/>');
      emit(2, '</xs:choice>');
      // A structured value has no object identity or linkage (XMI 7.8.7).
      if (entry.definition.kind === 'Class') fixed(true);
      else emit(2, '<xs:attribute ref="xmi:type"/>');
      for (const f of visible) {
        const p = f.property;
        if (p.composite || f.valueKind === 'structured-data') continue;
        spend();
        emit(
          2,
          '<xs:attribute' +
            attr({
              name: ncname(configuredDiagramXmiName(p)),
              type: f.valueKind === 'reference' ? (p.upper === 1 ? 'xs:IDREF' : 'xs:IDREFS') : scalar(p),
              use: 'optional',
            }) +
            '/>',
        );
      }
    };
    for (const entry of graph.classifiers(namespace.source)) {
      spend();
      const kind = entry.definition.kind,
        name = ncname(entry.definition.facts?.name ?? '');
      if (!(kind in declarations))
        xmiError(
          'unsupported-capability',
          'diagram-xmi-schema-declaration',
          'Unimplemented source classifier kind ' + kind + '.',
          entry.identity.ref,
        );
      declarations[kind as keyof typeof declarations]++;
      if (kind === 'PrimitiveType') {
        emit(
          1,
          '<xs:simpleType name="' +
            name +
            '"><xs:restriction base="' +
            primitive(entry.identity) +
            '"/></xs:simpleType>',
        );
      } else if (kind === 'Enumeration') {
        emit(1, '<xs:simpleType name="' + name + '">');
        emit(2, '<xs:restriction base="xs:string">');
        for (const literal of graph
          .definitions(namespace.source)
          .filter(
            (d) => d.definition.owner === entry.identity.ref && d.definition.kind === 'EnumerationLiteral',
          )) {
          spend();
          emit(3, '<xs:enumeration' + attr({ value: literal.definition.facts?.name ?? '' }) + '/>');
        }
        emit(2, '</xs:restriction>');
        emit(1, '</xs:simpleType>');
      } else if (kind === 'Association') {
        const ends = (entry.definition.references?.memberEnd ?? []).map((ref) =>
          graph.propertyById(ref, entry.identity.source),
        );
        if (ends.length !== 2 || new Set(ends.map((p) => p.name)).size !== 2)
          xmiError(
            'unsupported-capability',
            'diagram-xmi-schema-association',
            'The source association requires an unimplemented end layout.',
            entry.identity.ref,
          );
        emit(1, '<xs:element name="' + name + '">');
        emit(2, '<xs:complexType>');
        emit(3, '<xs:all>');
        for (const end of ends) {
          spend();
          emit(
            4,
            '<xs:element name="' +
              ncname(end.name) +
              '"><xs:complexType><xs:attributeGroup ref="xmi:ObjectAttribs"/><xs:attribute ref="xmi:id"/></xs:complexType></xs:element>',
          );
        }
        emit(3, '</xs:all>');
        emit(3, '<xs:attributeGroup ref="xmi:ObjectAttribs"/>');
        emit(3, '<xs:attribute ref="xmi:id"/>');
        emit(2, '</xs:complexType>');
        emit(1, '</xs:element>');
      } else {
        emit(1, '<xs:complexType name="' + name + '">');
        fields(entry);
        emit(1, '</xs:complexType>');
        emit(
          1,
          '<xs:element' +
            attr({
              name,
              type: namespace.prefix + ':' + name,
              ...(entry.definition.facts?.isAbstract === 'true' ? { abstract: 'true' } : {}),
            }) +
            '/>',
        );
      }
    }
    emit(0, '</xs:schema>');
    add(namespaces[index]!.fileName, w.toString());
  }
  // The XMI §8.2.2 framework subset covers the document, links and extensions
  // used by this configured codec.
  const w = writer(),
    emit = (d: number, s: string) => w.emit(d, s);
  emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
  emit(0, '<xs:schema xmlns:xs="' + XSD + '" xmlns:xmi="' + XMI + '" targetNamespace="' + XMI + '">');
  for (const n of namespaces)
    emit(1, '<xs:import namespace="' + n.namespace + '" schemaLocation="' + n.fileName + '"/>');
  for (const [name, type] of [
    ['id', 'ID'],
    ['label', 'string'],
    ['uuid', 'string'],
    ['idref', 'IDREF'],
    ['type', 'QName'],
  ])
    emit(1, '<xs:attribute name="' + name + '" type="xs:' + type + '"/>');
  emit(1, '<xs:attributeGroup name="ObjectAttribs">');
  for (const name of ['label', 'uuid', 'idref', 'type']) emit(2, '<xs:attribute ref="xmi:' + name + '"/>');
  emit(2, '<xs:attribute name="href" type="xs:anyURI"/>');
  emit(1, '</xs:attributeGroup>');
  emit(
    1,
    '<xs:complexType name="Any"><xs:sequence><xs:any minOccurs="0" maxOccurs="unbounded" processContents="skip"/></xs:sequence><xs:anyAttribute processContents="skip"/></xs:complexType>',
  );
  emit(
    1,
    '<xs:complexType name="Extension"><xs:sequence><xs:any minOccurs="0" maxOccurs="unbounded" processContents="lax"/></xs:sequence><xs:attribute ref="xmi:id"/><xs:attributeGroup ref="xmi:ObjectAttribs"/><xs:attribute name="extender" type="xs:string"/><xs:attribute name="extenderID" type="xs:string"/></xs:complexType>',
  );
  emit(1, '<xs:element name="Extension" type="xmi:Extension"/>');
  emit(
    1,
    '<xs:complexType name="XMI"><xs:sequence><xs:any minOccurs="0" maxOccurs="unbounded" processContents="strict"/></xs:sequence><xs:attribute ref="xmi:id"/><xs:attributeGroup ref="xmi:ObjectAttribs"/></xs:complexType>',
  );
  emit(1, '<xs:element name="XMI" type="xmi:XMI"/>');
  emit(0, '</xs:schema>');
  add('schema-xmi.xsd', w.toString());
  return immutableData({
    format: 'inkstick.uml-diagram-xmi-schemas',
    version: 1,
    profile: umlDiagramXmiProfile,
    files,
    namespaces,
    declarations,
    policy: {
      useSchemaExtensions: false,
      enforceMinimumMultiplicity: false,
      enforceMaximumMultiplicity: false,
      serialize: 'non-derived',
      childClassAndStructuredValues: 'xmi:Any',
      identityRequired: false,
    },
    limitations: [
      'The selected PTC text retains older section labels/namespaces;complete publication/dependency/mapping disposition remains open.',
      'Schema production 4b says regardless of derived;the selected serialize default is non-derived. This explicit disposition is not full schema-production conformance.',
      'Default xmi:Any skips child Class/structured values;XSD does not check their metaclasses,features,link targets or nested identities.',
      'Default multiplicity enforcement is off;XSD cannot establish normative model cardinalities,ownership,opposites,subsets,redefinitions,derived queries or invariants.',
      'The framework schema covers supported envelopes,identity,links,extensions and Any;complete documentation/difference vocabularies remain required.',
      'Flattened schemas use xmi:type as metadata,not xsi:type polymorphism. Abstract global elements reject definitions but nested Any content needs typed validation.',
      'All seven source namespaces are accounted for;this does not enable native earlier-release or association-root codec transport.',
    ],
    fullSchemaProductionConformance: false,
    fullModelValidation: false,
    fullDiagramInterchangeConformance: false,
  });
}
