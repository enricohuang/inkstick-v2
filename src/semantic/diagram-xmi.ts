import {
  diagramProfileMode,
  diagramProfilePreservationSchema,
  DiagramProfileXmiWriter,
  DiagramProfileXmiReader,
} from './diagram-xmi-profiles.js';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import type { Element } from '@xmldom/xmldom';
import { XmlWriter } from '../export/xml.js';
import { DiagramXmiWork, requireDiagramXmiProfile, umlDiagramXmiProfile } from './diagram-xmi-options.js';
import { UmlDiagramIndex } from './diagram-index.js';
import { UmlDiagramXmiBindingIndex } from './diagram-xmi-bindings.js';
import { DiagramValueCodec, isDiagramDataValue } from './diagram-values.js';
import {
  assertPassiveDiagramData,
  parseUmlDiagramJson,
  parseUmlDiagramAtom,
  diagramPropertyKey,
  type UmlDiagramDocument,
  type UmlDiagramAtom,
  type UmlDiagramDataValue,
} from './diagram-resources.js';
import {
  readSemanticJson,
  semanticResourceUriSchema,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelReference,
} from './resources.js';
import {
  MetamodelSourceGraphError,
  type MetamodelSourceIdentity,
  type QualifiedMetamodelProperty,
} from './metamodel-source-graph.js';
import type { UmlModelIdentity } from './ownership.js';
import { immutableData } from './immutable.js';
import { nativeXmlIds, isNativeXmlId, exactBinary64, binary64Real } from './xmi-values.js';
import { nativeRealValueKey } from './properties.js';
import {
  childElements,
  parseNativeXml,
  xmlSource,
  xmiError,
  xmiLimits,
  trimXmlWhitespace,
} from './xmi-xml.js';
import type { NativeXmiLimits, NativeXmiOrigin, NativeXmiResource } from './xmi-types.js';
import {
  umlDiagramXmiCapabilities,
  umlDiagramXmiProfileCapabilities,
  type UmlDiagramXmiImportOptions,
  type UmlDiagramXmiBundle,
  type UmlDiagramXmiExportOptions,
  type UmlDiagramXmiImport,
  type UmlDiagramXmiPreservation,
  type UmlDiagramXmiExtension,
  type DiagramXmiAddress,
} from './diagram-xmi-types.js';
import {
  configuredDiagramXmiName,
  diagramXmiDefault,
  diagramXmiScalarText,
  diagramXmiScalar,
  DiagramXmiValueWriter,
  diagramXmiFeature,
  readDiagramXmiData,
} from './diagram-xmi-values.js';
const X = 'http://www.omg.org/spec/XMI/20131001',
  XML = 'http://www.w3.org/XML/1998/namespace',
  XMLNS = 'http://www.w3.org/2000/xmlns/',
  XSI = 'http://www.w3.org/2001/XMLSchema-instance',
  U = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi',
  M = 'http://www.omg.org/spec/UML/20161101/UML.xmi';
const sha = (s: string) => createHash('sha256').update(s).digest('hex'),
  key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]),
  pk = diagramPropertyKey;
const stable = (v: unknown): unknown =>
  Array.isArray(v)
    ? v.map(stable)
    : v && typeof v === 'object'
      ? Object.fromEntries(
          Object.entries(v)
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            .map(([k, x]) => [k, stable(x)]),
        )
      : v;
export const umlDiagramXmiDocumentHash = (input: unknown) =>
  sha(JSON.stringify(stable(parseUmlDiagramJson(input))));
const identity = z.strictObject({ resource: semanticResourceUriSchema, ref: z.string().min(1) }),
  meta = z.strictObject({ source: semanticResourceUriSchema, ref: z.string().min(1) }),
  trail = z.array(z.strictObject({ field: z.string().min(1), index: z.number().int().nonnegative() })),
  address = { owner: identity, trail };
const extensionSchema = z.strictObject({
  resource: semanticResourceUriSchema,
  owner: z.string().min(1).optional(),
  xml: z.string(),
  namespaces: z
    .unknown()
    .refine(
      (v) =>
        !!v &&
        typeof v === 'object' &&
        !Array.isArray(v) &&
        Object.values(v).every((x) => typeof x === 'string'),
    ),
  documentSha256: z.string().regex(/^[a-f0-9]{64}$/),
});
const order = z.array(
  z.strictObject({ uri: semanticResourceUriSchema, elements: z.array(z.string().min(1)) }),
);
const preservationSchema = z.strictObject({
  profiles: diagramProfilePreservationSchema.optional(),
  format: z.literal('inkstick.diagram-xmi-preservation'),
  version: z.literal(1),
  resources: z.array(
    z.strictObject({
      uri: semanticResourceUriSchema,
      documentUri: semanticResourceUriSchema,
      xmlSha256: z.string().regex(/^[a-f0-9]{64}$/),
      identities: z.array(z.strictObject({ id: z.string().min(1), xmlId: z.string().min(1) })),
    }),
  ),
  partitions: z.strictObject({ model: order, diagram: order }),
  spellings: z.array(
    z.strictObject({
      ...address,
      fields: z.array(z.strictObject({ property: meta, name: z.string().min(1) })),
    }),
  ),
  properties: z.array(
    z.strictObject({
      ...address,
      property: meta,
      values: z.array(z.unknown()),
      reason: z.enum(['empty', 'default', 'derived', 'opposite', 'real-approximation', 'association-end']),
    }),
  ),
  inferred: z.array(z.strictObject({ owner: identity, property: meta })),
  explicitReferences: z.array(
    z.strictObject({ ...address, property: meta, indexes: z.array(z.number().int().nonnegative()) }),
  ),
});
const bundleSchema = z.strictObject({
  format: z.literal('inkstick.uml-diagram-xmi-bundle').optional(),
  version: z.literal(1).optional(),
  profile: z.literal(umlDiagramXmiProfile),
  resources: z.array(
    z.strictObject({
      uri: semanticResourceUriSchema,
      documentUri: semanticResourceUriSchema,
      xml: z.string(),
      sourceName: z.string().optional(),
    }),
  ),
  preservation: preservationSchema.optional(),
  diagnostics: z.array(z.unknown()).optional(),
  profileWork: z
    .strictObject({ maxSteps: z.number().int().positive(), usedSteps: z.number().int().nonnegative() })
    .optional(),
  capabilities: z.unknown().optional(),
});
function shape<T>(schema: z.ZodType<T>, input: unknown, code: string): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    xmiError(
      'malformed-transport',
      code,
      parsed.error.issues.map((e) => e.path.join('/') + ': ' + e.message).join('; '),
    );
  return parsed.data;
}
interface Node {
  identity: UmlModelIdentity;
  meta: MetamodelSourceIdentity;
  properties: Record<string, UmlDiagramAtom[]>;
  model: boolean;
  path: string;
}
interface Edge {
  parent: Node;
  property: QualifiedMetamodelProperty;
  child: Node;
}
function property(
  codec: DiagramValueCodec,
  type: MetamodelSourceIdentity,
  raw: string,
): QualifiedMetamodelProperty {
  try {
    if (raw.includes('#')) return codec.catalog.propertyById(raw);
    const matches = codec.namedFields(type, raw);
    if (matches.length !== 1)
      xmiError(
        'unsupported-capability',
        'diagram-xmi-field-identity',
        'Select an exact declared native field.',
        raw,
      );
    return matches[0]!;
  } catch (e) {
    if (!(e instanceof MetamodelSourceGraphError)) throw e;
    return xmiError('unsupported-capability', 'diagram-xmi-field-identity', e.message, raw);
  }
}
function lower(document: UmlDiagramDocument, bindings: UmlDiagramXmiBindingIndex, work: DiagramXmiWork) {
  const codec = new DiagramValueCodec(bindings.catalog),
    nodes = new Map<string, Node>(),
    spellings: UmlDiagramXmiPreservation['spellings'][number][] = [],
    reference = (atom: UmlDiagramAtom, uri: string): UmlModelIdentity => {
      if (!atom || typeof atom !== 'object' || !('ref' in atom))
        return xmiError(
          'invalid-model',
          'diagram-xmi-reference',
          'The native field requires an object reference.',
        );
      return { resource: atom.resource ?? uri, ref: atom.ref };
    };
  for (const [model, resources] of [
    [true, document.model.resources],
    [false, document.resources],
  ] as const)
    for (const [rn, r] of resources.entries())
      for (const [en, e] of r.elements.entries()) {
        work.spend();
        const type = model
            ? { source: M, ref: e.metaclass as string }
            : (e.metaclass as MetamodelSourceIdentity),
          props: Record<string, UmlDiagramAtom[]> = {},
          fields: UmlDiagramXmiPreservation['spellings'][number]['fields'][number][] = [],
          id = { resource: r.uri, ref: e.id };
        for (const [raw, values] of Object.entries(e.properties)) {
          const p = property(codec, type, raw);
          props[pk(p.identity)] = structuredClone(values) as UmlDiagramAtom[];
          fields.push({ property: p.identity, name: raw });
          const errors: SemanticDiagnostic[] = [];
          codec.collection(p, values, raw, {
            maxDepth: 64,
            spend: work.spend,
            issue: (code, message, path, category = 'invalid-model') =>
              errors.push({
                severity: 'error',
                category,
                code,
                message,
                path,
                hint: 'Repair the selected typed field.',
              }),
            reference: (a) => key(reference(a, r.uri)),
          });
          if (errors.length) throw new SemanticDataError(errors);
        }
        const node = {
          identity: id,
          meta: type,
          properties: props,
          model,
          path: (model ? '/model' : '') + '/resources/' + rn + '/elements/' + en,
        };
        nodes.set(key(id), node);
        spellings.push({ owner: id, trail: [], fields });
      }
  return { nodes, codec, spellings, reference };
}
function nesting(
  index: UmlDiagramIndex,
  nodes: Map<string, Node>,
  bindings: UmlDiagramXmiBindingIndex,
  work: DiagramXmiWork,
): Map<string, Edge> {
  const result = new Map<string, Edge>();
  for (const node of nodes.values()) {
    work.spend();
    const owner = index.ownerOf(node.identity);
    if (!owner || owner.resource !== node.identity.resource) continue;
    const parent = nodes.get(key(owner))!,
      candidates = bindings
        .features(parent.meta)
        .filter(
          (f) =>
            f.serialized &&
            f.property.composite &&
            index
              .referenceSet(parent.identity, f.property.identity)
              .some((r) => key(r) === key(node.identity)),
        );
    if (!candidates.length)
      xmiError(
        'unsupported-capability',
        'diagram-xmi-containment-basis',
        'A same-document owner has no serializable declared composite basis.',
      );
    const specific = candidates.filter(
      (a) =>
        !candidates.some(
          (b) =>
            b !== a &&
            [...b.property.subsets, ...b.property.redefines].some((p) => pk(p) === pk(a.property.identity)),
        ),
    );
    specific.sort((a, b) => pk(a.property.identity).localeCompare(pk(b.property.identity)));
    result.set(key(node.identity), {
      parent,
      child: node,
      property: (specific[0] ?? candidates[0])!.property,
    });
  }
  return result;
}
function closeExtension(e: UmlDiagramXmiExtension, limits: NativeXmiLimits): string {
  const w = new XmlWriter({
      format: 'diagram extension namespace context',
      maxBytes: limits.maxBytes,
      maxDepth: limits.maxDepth,
      invalid: (p) =>
        xmiError('malformed-transport', 'diagram-extension-namespace', 'Invalid extension namespace.', p),
    }),
    attrs = Object.fromEntries(
      Object.entries(e.namespaces)
        .filter(([p]) => p !== 'xml')
        .map(([p, v]) => [p ? 'xmlns:' + p : 'xmlns', v]),
    ),
    opening = '<context' + w.attributes(attrs, '') + '>',
    parsed = parseNativeXml(opening + e.xml + '</context>', '<extension-context>', {
      ...limits,
      maxBytes: limits.maxBytes + Buffer.byteLength(opening) + 10,
      maxDepth: limits.maxDepth + 1,
      maxXmlNodes: limits.maxXmlNodes + 1,
    }).document.documentElement!,
    children = childElements(parsed),
    root = children[0];
  if (
    children.length !== 1 ||
    root?.namespaceURI !== X ||
    root.localName !== 'Extension' ||
    !e.xml.startsWith('<' + root.tagName)
  )
    xmiError(
      'malformed-transport',
      'diagram-extension-shape',
      'A passive vendor record must contain exactly one xmi:Extension.',
    );
  const declarations = Object.fromEntries(
      Object.entries(e.namespaces)
        .filter(([p]) => p !== 'xml' && !root.hasAttribute(p ? 'xmlns:' + p : 'xmlns'))
        .map(([p, v]) => [p ? 'xmlns:' + p : 'xmlns', v]),
    ),
    at = 1 + root.tagName.length;
  return e.xml.slice(0, at) + w.attributes(declarations, '') + e.xml.slice(at);
}
/** Standard typed graph/data XML with an explicitly selected xmiName tag profile. */
// XMI 2.5 PTC §§7.6 and 7.8 share object identity between native UML
// and UMLDI. Separate canonical partitions can occupy the same XML resource.
export function exportUmlDiagramXmi(
  input: unknown,
  options: UmlDiagramXmiExportOptions,
): UmlDiagramXmiBundle {
  requireDiagramXmiProfile(options?.profile);
  const withProfiles = diagramProfileMode(options);
  const work = new DiagramXmiWork(options.maxSteps),
    limits = xmiLimits(options.limits),
    index = new UmlDiagramIndex(input, { maxSteps: work.max });
  index.assertStoredFacets();
  const document = index.document,
    bindings = new UmlDiagramXmiBindingIndex({ maxSteps: work.max }),
    { nodes, codec, spellings, reference } = lower(document, bindings, work),
    edges = nesting(index, nodes, bindings, work),
    uris = [...new Set([...document.model.resources, ...document.resources].map((r) => r.uri))];
  if (nodes.size > limits.maxElements)
    xmiError(
      'malformed-transport',
      'xmi-model-element-limit',
      'The combined document exceeds the explicit element limit.',
    );
  const diagnostics: SemanticDiagnostic[] = [],
    profileXml = withProfiles
      ? new DiagramProfileXmiWriter(
          document.model,
          options,
          diagnostics,
          bindings.namespaces.map((n) => n.namespace),
        )
      : undefined;
  for (const instance of profileXml?.instances ?? [])
    if (nodes.has(key({ resource: instance.resource, ref: instance.id })))
      xmiError(
        'invalid-model',
        'diagram-profile-identity-collision',
        'A profile instance collides with a native/diagram definition.',
        '/profileData',
      );
  if (nodes.size + (profileXml?.instances.length ?? 0) > limits.maxElements)
    xmiError(
      'malformed-transport',
      'xmi-model-element-limit',
      'Combined native/diagram/profile definitions exceed the element limit.',
    );
  const idMaps = new Map(
      uris.map((uri) => [
        uri,
        nativeXmlIds(
          [...nodes.values()]
            .filter((n) => n.identity.resource === uri)
            .map((n) => n.identity.ref)
            .concat((profileXml?.instances ?? []).filter((i) => i.resource === uri).map((i) => i.id)),
        ),
      ]),
    ),
    locations = new Map(uris.map((uri, n) => [uri, 'file:///inkstick-diagram-xmi/resource-' + n + '.xmi'])),
    properties: UmlDiagramXmiPreservation['properties'][number][] = [],
    inferred: UmlDiagramXmiPreservation['inferred'][number][] = [],
    explicitReferences: UmlDiagramXmiPreservation['explicitReferences'][number][] = [],
    extensions = new Map<string, string[]>(),
    documentSha256 = umlDiagramXmiDocumentHash(document);
  if (
    (options.lossMode !== undefined && !['strict', 'allow'].includes(options.lossMode)) ||
    (options.extensionDecision !== undefined &&
      !['reject', 'preserve', 'drop'].includes(options.extensionDecision))
  )
    xmiError('malformed-transport', 'diagram-xmi-option', 'Use the declared loss/extension options.');
  assertPassiveDiagramData(options.extensions ?? []);
  for (const raw of options.extensions ?? []) {
    work.spend();
    const e = shape(extensionSchema, raw, 'diagram-extension-shape') as UmlDiagramXmiExtension;
    if (!uris.includes(e.resource) || (e.owner && !nodes.has(key({ resource: e.resource, ref: e.owner }))))
      xmiError('migration-loss', 'diagram-opaque-anchor-missing', 'The opaque anchor no longer exists.');
    const changed = e.documentSha256 !== documentSha256,
      decision = options.extensionDecision ?? 'reject';
    if (changed && decision === 'reject')
      xmiError(
        'migration-loss',
        'diagram-opaque-anchor-changed',
        'The document changed since the opaque extension was anchored.',
      );
    if (changed && decision === 'drop') {
      if (options.lossMode !== 'allow')
        xmiError(
          'migration-loss',
          'diagram-opaque-drop-requires-loss',
          'Dropping an extension requires allow loss mode.',
        );
      diagnostics.push({
        severity: 'warning',
        category: 'migration-loss',
        code: 'diagram-opaque-dropped',
        path: '',
        message: 'An opaque extension was dropped by explicit decision.',
        hint: 'Keep its original artifact to retain its data.',
      });
      continue;
    }
    if (changed)
      diagnostics.push({
        severity: 'warning',
        category: 'semantic-variation',
        code: 'diagram-opaque-preserved',
        path: '',
        message:
          'Opaque vendor content was explicitly retained after an edit;its semantics remain unverified.',
        hint: 'Review the opaque anchor independently.',
      });
    const k = JSON.stringify([e.resource, e.owner ?? null]),
      list = extensions.get(k) ?? [];
    list.push(closeExtension(e, limits));
    extensions.set(k, list);
  }
  const resources: NativeXmiResource[] = [];
  let total = 0;
  for (const uri of uris) {
    const writer = new XmlWriter({
        format: 'diagram XMI',
        maxBytes: limits.maxBytes,
        maxDepth: limits.maxDepth,
        invalid: (p) =>
          xmiError('migration-loss', 'diagram-xml-string', 'A canonical String is forbidden by XML1.0.', p),
      }),
      emit = (d: number, line: string) => {
        work.spend();
        try {
          writer.emit(d, line);
        } catch (e) {
          if (e instanceof RangeError)
            xmiError(
              'malformed-transport',
              d > limits.maxDepth ? 'xmi-depth-limit' : 'xmi-byte-limit',
              e.message,
            );
          throw e;
        }
      },
      data = new DiagramXmiValueWriter(
        bindings,
        writer,
        emit,
        (v) => properties.push(v),
        (v) => spellings.push(v),
        diagnostics,
        options.lossMode ?? 'strict',
        work.spend,
      ),
      emitted = new Set<string>();
    const ext = (owner: string | undefined, d: number) => {
      for (const xml of extensions.get(JSON.stringify([uri, owner ?? null])) ?? []) emit(d, xml);
    };
    const write = (node: Node, tag: string, depth: number) => {
      work.spend();
      if (emitted.has(node.identity.ref))
        xmiError('invalid-model', 'diagram-xmi-duplicate-definition', 'A definition would be emitted twice.');
      emitted.add(node.identity.ref);
      const name = bindings.classifierName(node.meta),
        attrs: Record<string, string> = {
          'xmi:id': idMaps.get(uri)!.get(node.identity.ref)!,
          'xmi:type': name.qname,
        },
        fields: { p: QualifiedMetamodelProperty; values: readonly UmlDiagramAtom[] }[] = [],
        stored = new Map<string, readonly UmlDiagramAtom[]>(Object.entries(node.properties)),
        edge = edges.get(key(node.identity));
      for (const child of nodes.values()) {
        const e = edges.get(key(child.identity));
        if (e && key(e.parent.identity) === key(node.identity) && !stored.has(pk(e.property.identity))) {
          stored.set(pk(e.property.identity), index.referenceSet(node.identity, e.property.identity));
          inferred.push({ owner: node.identity, property: e.property.identity });
        }
      }
      for (const [raw, values] of stored) {
        work.spend();
        const p = codec.catalog.propertyById(raw),
          declared = bindings.features(node.meta).some((f) => pk(f.property.identity) === pk(p.identity)),
          address = { owner: node.identity, trail: [] },
          opposite =
            edge &&
            p.opposites.some((v) => pk(v) === pk(edge.property.identity)) &&
            values.length === 1 &&
            key(reference(values[0]!, uri)) === key(edge.parent.identity),
          isDefaultLiteral =
            edge?.property.identity.ref === 'Property-defaultValue' && edge.property.identity.source === M;
        const reason: UmlDiagramXmiPreservation['properties'][number]['reason'] | undefined = p.derived
          ? 'derived'
          : opposite
            ? 'opposite'
            : !declared
              ? 'association-end'
              : !isDefaultLiteral && diagramXmiDefault(p, values, bindings)
                ? 'default'
                : undefined;
        if (reason) {
          properties.push({ ...address, property: p.identity, values, reason });
          continue;
        }
        const type = p.type && bindings.catalog.definition(p.type).definition,
          local = values
            .map((v, n) => (v && typeof v === 'object' && 'ref' in v && v.resource === uri ? n : -1))
            .filter((n) => n >= 0);
        if (local.length) explicitReferences.push({ ...address, property: p.identity, indexes: local });
        const wire = data.scalar(values, p, address);
        if (values.length && type?.kind !== 'Class' && type?.kind !== 'DataType' && p.upper === 1)
          attrs[configuredDiagramXmiName(p)] = diagramXmiScalarText(wire[0]!);
        else fields.push({ p, values: wire });
      }
      emit(depth, '<' + tag + writer.attributes(attrs, node.path) + '>');
      for (const { p, values } of fields) {
        if (!values.length) {
          // A present empty collection has its own wire form. It cannot be
          // inferred from a missing field, which can imply a native default.
          emit(depth + 1, '<' + configuredDiagramXmiName(p) + ' xsi:nil="true"/>');
          continue;
        }
        for (const [atom, n] of values.map((a, n) => [a, n] as const)) {
          work.spend();
          const field = configuredDiagramXmiName(p);
          if (isDiagramDataValue(atom))
            data.data(atom, field, depth + 1, {
              owner: node.identity,
              trail: [{ field: pk(p.identity), index: n }],
            });
          else if (p.type && bindings.catalog.definition(p.type).definition.kind === 'Class') {
            const target = reference(atom, uri),
              e = edges.get(key(target));
            if (
              e &&
              pk(e.property.identity) === pk(p.identity) &&
              key(e.parent.identity) === key(node.identity)
            )
              write(nodes.get(key(target))!, field, depth + 1);
            else {
              const id = idMaps.get(target.resource)?.get(target.ref);
              if (!id)
                xmiError(
                  'unresolved-resource',
                  'diagram-xmi-target',
                  'The XML target has no explicit identity.',
                );
              const link =
                target.resource === uri
                  ? { 'xmi:idref': id }
                  : { href: locations.get(target.resource)! + '#' + encodeURIComponent(id) };
              emit(depth + 1, '<' + field + writer.attributes(link, '') + '/>');
            }
          } else
            emit(
              depth + 1,
              '<' + field + '>' + writer.escape(diagramXmiScalarText(atom), '') + '</' + field + '>',
            );
        }
      }
      ext(node.identity.ref, depth + 1);
      emit(depth, '</' + tag + '>');
    };
    emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
    emit(
      0,
      '<xmi:XMI' +
        writer.attributes(
          {
            'xmlns:xmi': X,
            'xmlns:xsi': XSI,
            ...Object.fromEntries(bindings.namespaces.map((n) => ['xmlns:' + n.prefix, n.namespace])),
            ...profileXml?.namespaces,
          },
          '',
        ) +
        '>',
    );
    for (const node of nodes.values())
      if (node.identity.resource === uri && !edges.has(key(node.identity)))
        write(node, bindings.classifierName(node.meta).qname, 1);
    if (emitted.size !== [...nodes.values()].filter((n) => n.identity.resource === uri).length)
      xmiError(
        'invalid-model',
        'diagram-xmi-unserialized-node',
        'No serializable containment basis reached every node.',
      );
    profileXml?.write(
      uri,
      writer,
      emit,
      (id) => idMaps.get(id.resource)!.get(id.ref)!,
      (target, from) => {
        const id = idMaps.get(target.resource)?.get(target.ref);
        if (!id)
          xmiError(
            'unresolved-resource',
            'diagram-xmi-target',
            'A profile reference has no supplied definition.',
          );
        return target.resource === from
          ? { 'xmi:idref': id }
          : { href: locations.get(target.resource)! + '#' + encodeURIComponent(id) };
      },
    );
    ext(undefined, 1);
    emit(0, '</xmi:XMI>');
    const xml = writer.toString();
    parseNativeXml(xml, locations.get(uri)!, limits);
    total += Buffer.byteLength(xml);
    if (total > limits.maxBytes)
      xmiError('malformed-transport', 'xmi-byte-limit', 'Combined XML exceeds its byte limit.');
    resources.push({ uri, documentUri: locations.get(uri)!, xml });
  }
  // Keep canonical IDs, omitted defaults and storage order alongside the
  // actual XML. Import applies that record only to the exact XML digest.
  const preservation: UmlDiagramXmiPreservation = {
    format: 'inkstick.diagram-xmi-preservation',
    version: 1,
    resources: resources.map((r) => ({
      uri: r.uri,
      documentUri: r.documentUri,
      xmlSha256: sha(r.xml),
      identities: [...idMaps.get(r.uri)!].map(([id, xmlId]) => ({ id, xmlId })),
    })),
    partitions: {
      model: document.model.resources.map((r) => ({ uri: r.uri, elements: r.elements.map((e) => e.id) })),
      diagram: document.resources.map((r) => ({ uri: r.uri, elements: r.elements.map((e) => e.id) })),
    },
    spellings,
    properties,
    inferred,
    explicitReferences,
    ...(profileXml?.preservation() ? { profiles: profileXml.preservation() } : {}),
  };
  return immutableData({
    format: 'inkstick.uml-diagram-xmi-bundle',
    version: 1,
    profile: umlDiagramXmiProfile,
    resources,
    preservation,
    diagnostics,
    capabilities: withProfiles ? umlDiagramXmiProfileCapabilities : umlDiagramXmiCapabilities,
    ...(profileXml ? { profileWork: profileXml.snapshot() } : {}),
  });
}
export function importUmlDiagramXmi(
  input: unknown,
  options: UmlDiagramXmiImportOptions = {},
): UmlDiagramXmiImport {
  const withProfiles = diagramProfileMode(options);
  const raw = readSemanticJson(input);
  assertPassiveDiagramData(raw);
  if (raw && typeof raw === 'object' && 'profile' in raw) requireDiagramXmiProfile(raw.profile);
  const bundle = shape(bundleSchema, raw, 'diagram-xmi-bundle-shape'),
    limits = xmiLimits(options.limits),
    work = new DiagramXmiWork(options.maxSteps),
    bindings = new UmlDiagramXmiBindingIndex({ maxSteps: work.max }),
    codec = new DiagramValueCodec(bindings.catalog),
    preservation = bundle.preservation as UmlDiagramXmiPreservation | undefined,
    profileXml = withProfiles ? new DiagramProfileXmiReader(options, preservation?.profiles) : undefined,
    nodes = new Map<string, Node>(),
    origins: NativeXmiOrigin[] = [],
    edges = new Map<string, Edge>(),
    rawExtensions: Omit<UmlDiagramXmiExtension, 'documentSha256'>[] = [],
    catalog = new Map<string, NativeXmiResource>(),
    idMaps = new Map<string, Map<string, string>>(),
    proxyTypes: {
      target: UmlModelIdentity;
      type: MetamodelSourceIdentity;
      source: ReturnType<typeof xmlSource>;
    }[] = [];
  let total = 0,
    count = 0;
  if (preservation?.profiles && !withProfiles)
    xmiError(
      'unsupported-capability',
      'diagram-profile-mode-required',
      'This source-bound bundle requires diagramProfiles:true.',
      '/options/diagramProfiles',
    );
  const diagnostics: SemanticDiagnostic[] = [];
  if (bundle.diagnostics) {
    for (const d of bundle.diagnostics) {
      if (
        !d ||
        typeof d !== 'object' ||
        !('severity' in d) ||
        d.severity !== 'warning' ||
        !('category' in d) ||
        !['migration-loss', 'semantic-variation'].includes(d.category as string) ||
        !('code' in d) ||
        typeof d.code !== 'string' ||
        !('message' in d) ||
        typeof d.message !== 'string'
      )
        xmiError(
          'malformed-transport',
          'diagram-xmi-diagnostics',
          'Only explicit passive codec warnings may be carried in a bundle.',
        );
      diagnostics.push(d as SemanticDiagnostic);
    }
  }
  for (const r of bundle.resources) {
    work.spend();
    if (catalog.has(r.documentUri) || [...catalog.values()].some((p) => p.uri === r.uri))
      xmiError(
        'malformed-transport',
        'diagram-xmi-duplicate-resource',
        'Resource/document identities must be unique.',
      );
    catalog.set(r.documentUri, r);
    total += Buffer.byteLength(r.xml);
    if (total > limits.maxBytes)
      xmiError('malformed-transport', 'xmi-byte-limit', 'Combined XML exceeds its byte limit.');
    const pin = preservation?.resources.find((p) => p.uri === r.uri);
    if (preservation && (!pin || pin.documentUri !== r.documentUri || pin.xmlSha256 !== sha(r.xml)))
      xmiError(
        'malformed-transport',
        'diagram-xmi-preservation-source',
        'Preservation is bound to exact XML bytes and document identities.',
      );
    const map = new Map<string, string>(),
      ids = new Set<string>();
    for (const id of pin?.identities ?? []) {
      if (map.has(id.xmlId) || ids.has(id.id) || !isNativeXmlId(id.xmlId))
        xmiError(
          'malformed-transport',
          'diagram-xmi-preservation-ids',
          'Preservation identity maps must be valid and bijective.',
        );
      map.set(id.xmlId, id.id);
      ids.add(id.id);
    }
    idMaps.set(r.uri, map);
  }
  if (
    preservation &&
    (preservation.resources.length !== bundle.resources.length ||
      new Set(preservation.resources.map((r) => r.uri)).size !== preservation.resources.length)
  )
    xmiError(
      'malformed-transport',
      'diagram-xmi-preservation-source',
      'Preservation resources do not match the explicit catalog.',
    );
  for (const resource of bundle.resources) {
    const name = resource.sourceName ?? resource.documentUri,
      { document, spans } = parseNativeXml(resource.xml, name, limits),
      root = document.documentElement!,
      origin = (e: Element) => xmlSource(resource.xml, name, spans.get(e)!.start),
      fail = (e: Element, category: SemanticDiagnostic['category'], code: string, message: string): never =>
        xmiError(
          category,
          code,
          message,
          '',
          origin(e),
          e.getAttributeNS(X, 'id') ?? undefined,
          resource.uri,
        ),
      seen = new Set<string>();
    const located = <T,>(e: Element, fn: () => T): T => {
      try {
        return fn();
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        throw new SemanticDataError(
          error.diagnostics.map((d) => ({
            ...d,
            source: d.source ?? origin(e),
            resourceUri: d.resourceUri ?? resource.uri,
          })),
        );
      }
    };
    const readType = (e: Element, expected?: MetamodelSourceIdentity): MetamodelSourceIdentity =>
      located(e, () => {
        if (e.hasAttributeNS(XSI, 'type'))
          return fail(
            e,
            'unsupported-capability',
            'diagram-xsi-type-unavailable',
            'The selected profile has no schema-extension xsi:type mapping.',
          );
        const declared = e.getAttributeNS(X, 'type');
        let type = expected;
        if (declared !== null) {
          const parts = trimXmlWhitespace(declared).split(':'),
            prefix = parts.length === 2 ? parts[0]! : null;
          if (parts.length > 2 || !parts.at(-1))
            return fail(
              e,
              'malformed-transport',
              'diagram-xmi-type-name',
              'A type annotation must be a QName.',
            );
          type = bindings.resolveClassifier(e.lookupNamespaceURI(prefix) ?? '', parts.at(-1)!);
        }
        if (!type)
          return fail(
            e,
            'invalid-model',
            'diagram-xmi-type-required',
            'A concrete native type must be established.',
          );
        const n = bindings.classifierName(type);
        if (expected && pk(type) !== pk(expected) && !bindings.catalog.isSubtypeOf(type, expected))
          return fail(
            e,
            'invalid-model',
            'diagram-xmi-type-conformance',
            'The concrete type does not conform to the declared field/root type.',
          );
        return type;
      });
    const base = (e: Element) => {
      let uri = resource.documentUri;
      const chain: Element[] = [];
      let at: Element | null = e;
      while (at) {
        chain.push(at);
        at = at.parentNode?.nodeType === 1 ? (at.parentNode as Element) : null;
      }
      for (const p of chain.reverse()) {
        const value = p.getAttributeNS(XML, 'base');
        if (value !== null)
          try {
            uri = new URL(value, uri).href;
          } catch {
            return fail(p, 'malformed-transport', 'diagram-xml-base', 'xml:base is not a resolvable URI.');
          }
      }
      return uri;
    };
    const ref = (e: Element, idref: string | null, href: string | null): UmlModelReference => {
      work.spend();
      if ((idref === null) === (href === null))
        return fail(e, 'malformed-transport', 'diagram-xmi-reference-form', 'Use exactly one idref or href.');
      let target = resource,
        id = idref === null ? '' : trimXmlWhitespace(idref);
      if (href !== null) {
        let link: URL;
        try {
          link = new URL(href, base(e));
          id = decodeURIComponent(link.hash.slice(1));
          link.hash = '';
        } catch {
          return fail(
            e,
            'malformed-transport',
            'diagram-xmi-href',
            'The link or fragment is not a valid URI reference.',
          );
        }
        target = catalog.get(link.href)!;
        if (!target)
          return fail(
            e,
            'unresolved-resource',
            'diagram-xmi-document-unavailable',
            'The target is absent from the explicit document catalog;no URI is fetched.',
          );
      }
      if (!isNativeXmlId(id))
        return fail(
          e,
          id.startsWith('xpointer(') ? 'unsupported-capability' : 'malformed-transport',
          'diagram-xmi-fragment',
          'The selected profile requires an XML ID fragment.',
        );
      const mapped = idMaps.get(target.uri)?.get(id) ?? id;
      return target.uri === resource.uri ? { ref: mapped } : { resource: target.uri, ref: mapped };
    };
    const namespaceContext = (e: Element) => {
      const values = new Map<string, string>(),
        chain: Element[] = [];
      let at: Element | null = e;
      while (at) {
        chain.push(at);
        at = at.parentNode?.nodeType === 1 ? (at.parentNode as Element) : null;
      }
      for (const p of chain.reverse())
        for (const a of Array.from(p.attributes))
          if (a.namespaceURI === XMLNS)
            values.set(a.name === 'xmlns' ? '' : (a.localName ?? a.name), a.value);
      return Object.fromEntries(values);
    };
    const extension = (e: Element, owner?: string) =>
      rawExtensions.push({
        resource: resource.uri,
        owner,
        xml: resource.xml.slice(spans.get(e)!.start, spans.get(e)!.end),
        namespaces: namespaceContext(e),
      });
    const add = (node: Node, p: QualifiedMetamodelProperty, value: UmlDiagramAtom, e: Element) => {
      const k = pk(p.identity);
      node.properties[k] ??= [];
      node.properties[k]!.push(value);
      origins.push({
        resourceUri: node.identity.resource,
        elementId: node.identity.ref,
        path: '/properties/' + k,
        source: origin(e),
      });
    };
    const definitionIdentity = (e: Element): UmlModelIdentity => {
      work.spend();
      if (++count > limits.maxElements)
        return fail(
          e,
          'malformed-transport',
          'xmi-model-element-limit',
          'Combined definitions exceed the element limit.',
        );
      const xmlId = e.getAttributeNS(X, 'id');
      if (xmlId === null)
        return fail(
          e,
          'unsupported-capability',
          'diagram-xmi-anonymous-unavailable',
          'Anonymous definitions require a separate identity allocation profile.',
        );
      if (!isNativeXmlId(xmlId) || seen.has(xmlId))
        return fail(
          e,
          'malformed-transport',
          'diagram-xmi-duplicate-id',
          'Definitions need unique valid XML IDs.',
        );
      seen.add(xmlId);
      if (preservation && !idMaps.get(resource.uri)!.has(xmlId))
        return fail(
          e,
          'malformed-transport',
          'diagram-xmi-preservation-ids',
          'A definition is absent from its preservation identity map.',
        );
      return { resource: resource.uri, ref: idMaps.get(resource.uri)?.get(xmlId) ?? xmlId };
    };
    const read = (e: Element, expected?: MetamodelSourceIdentity): Node =>
      located(e, () => {
        const identity = definitionIdentity(e);
        const type = readType(e, expected);
        if (bindings.classifierName(type).abstract)
          return fail(
            e,
            'invalid-model',
            'abstract-metaclass',
            'An abstract classifier cannot be instantiated.',
          );
        if (type.source !== U && type.source !== M)
          return fail(
            e,
            'unsupported-capability',
            'diagram-xmi-native-version',
            'Only native251semantic and UMLDI definitions belong to this canonical profile.',
          );
        const id = identity.ref,
          node: Node = { identity, meta: type, model: type.source === M, properties: {}, path: '' };
        nodes.set(key(node.identity), node);
        origins.push({ resourceUri: resource.uri, elementId: id, path: '', source: origin(e) });
        if (
          Array.from(e.childNodes).some(
            (n) => (n.nodeType === 3 || n.nodeType === 4) && n.nodeValue && trimXmlWhitespace(n.nodeValue),
          )
        )
          return fail(
            e,
            'malformed-transport',
            'diagram-xmi-object-text',
            'Object definitions cannot contain unmapped character data.',
          );
        for (const a of Array.from(e.attributes)) {
          if (
            a.namespaceURI === XMLNS ||
            (a.namespaceURI === X && ['id', 'type'].includes(a.localName ?? a.name)) ||
            (a.namespaceURI === XML && ['base', 'space'].includes(a.localName ?? a.name))
          )
            continue;
          if (a.namespaceURI)
            return fail(
              e,
              'unsupported-capability',
              'diagram-xmi-object-attribute',
              'Unimplemented namespaced object attribute: ' + a.name,
            );
          if (a.name === 'href')
            return fail(
              e,
              'unsupported-capability',
              'diagram-xmi-proxy-unavailable',
              'Cached object-definition proxies require a separate identity profile.',
            );
          const p = diagramXmiFeature(bindings, type, a.name),
            kind = p.type && bindings.catalog.definition(p.type).definition.kind;
          if (kind === 'Class')
            for (const id of trimXmlWhitespace(a.value)
              .split(/[ \t\r\n]+/)
              .filter(Boolean))
              add(node, p, ref(e, id, null), e);
          else {
            if (kind === 'DataType' || p.upper !== 1)
              return fail(
                e,
                'malformed-transport',
                'diagram-xmi-primitive-attribute',
                'Structured or multivalued data require XML elements.',
              );
            add(node, p, diagramXmiScalar(a.value, p, bindings), e);
          }
        }
        const attributes = new Set(Object.keys(node.properties));
        for (const child of childElements(e)) {
          if (child.namespaceURI === X && child.localName === 'Extension') {
            extension(child, id);
            continue;
          }
          if (child.namespaceURI)
            return fail(
              child,
              'unsupported-capability',
              'diagram-xmi-property-namespace',
              'The configured default property-element mapping uses unqualified names.',
            );
          const p = diagramXmiFeature(bindings, type, child.localName ?? child.tagName),
            k = pk(p.identity);
          if (attributes.has(k))
            return fail(
              child,
              'malformed-transport',
              'diagram-xmi-duplicate-representation',
              'A field cannot occur as both attribute and elements.',
            );
          const kind = p.type && bindings.catalog.definition(p.type).definition.kind,
            idref = child.getAttributeNS(X, 'idref'),
            href = child.getAttribute('href');
          const nil = child.getAttributeNS(XSI, 'nil');
          if (nil === 'true' || nil === '1') {
            if (
              Object.hasOwn(node.properties, k) ||
              childElements(child).length ||
              (child.textContent && trimXmlWhitespace(child.textContent)) ||
              Array.from(child.attributes).some(
                (a) => !(a.namespaceURI === XMLNS || (a.namespaceURI === XSI && a.localName === 'nil')),
              )
            )
              return fail(
                child,
                'malformed-transport',
                'diagram-xmi-nil-contents',
                'A nil field cannot mix values or attributes.',
              );
            node.properties[k] = [];
            continue;
          }
          if (nil !== null)
            return fail(
              child,
              'unsupported-capability',
              'diagram-xmi-nil-form-unavailable',
              'This profile currently accepts only true nil fields.',
            );
          if (kind === 'Class') {
            if (idref !== null || href !== null) {
              if (childElements(child).length || (child.textContent && trimXmlWhitespace(child.textContent)))
                return fail(
                  child,
                  'malformed-transport',
                  'diagram-xmi-reference-contents',
                  'A link cannot contain a nested definition or data.',
                );
              for (const a of Array.from(child.attributes))
                if (!(
                  a.namespaceURI === XMLNS ||
                  (a.namespaceURI === X && ['idref', 'type'].includes(a.localName ?? a.name)) ||
                  (!a.namespaceURI && a.name === 'href')
                ))
                  return fail(
                    child,
                    'unsupported-capability',
                    'diagram-xmi-reference-attribute',
                    'Unimplemented link attribute.',
                  );
              const target = ref(child, idref, href);
              if (child.hasAttributeNS(X, 'type'))
                proxyTypes.push({
                  target: { resource: target.resource ?? resource.uri, ref: target.ref },
                  type: readType(child, p.type),
                  source: origin(child),
                });
              add(node, p, target, child);
            } else {
              const nested = read(child, p.type);
              if (!p.composite)
                return fail(
                  child,
                  'invalid-model',
                  'diagram-xmi-noncomposite-definition',
                  'A nested object definition requires composite ownership.',
                );
              edges.set(key(nested.identity), { parent: node, child: nested, property: p });
              add(node, p, { ref: nested.identity.ref }, child);
            }
          } else if (kind === 'DataType')
            add(node, p, readDiagramXmiData(child, bindings, p.type, readType, work.spend), child);
          else {
            if (child.attributes.length || childElements(child).length)
              return fail(
                child,
                'malformed-transport',
                'diagram-xmi-primitive-contents',
                'Primitive property elements carry only character data.',
              );
            add(node, p, diagramXmiScalar(child.textContent ?? '', p, bindings), child);
          }
        }
        return node;
      });
    const object = (e: Element) =>
      located(e, () => {
        // Resolve Profile namespaces and base/tag targets after all native
        // definitions have been read. Resource order cannot affect which
        // definition or stereotype role a primary element selects.
        if (profileXml && !bindings.namespaces.some((n) => n.namespace === (e.namespaceURI ?? ''))) {
          const identity = definitionIdentity(e);
          profileXml.pending.push({
            identity,
            element: e,
            source: origin(e),
            sourceAt: origin,
            reference: ref,
          });
          return;
        }
        return read(e, bindings.resolveClassifier(e.namespaceURI ?? '', e.localName ?? e.tagName));
      });
    if (root.namespaceURI === X && root.localName === 'XMI') {
      for (const a of Array.from(root.attributes))
        if (!(a.namespaceURI === XMLNS || (a.namespaceURI === XML && a.localName === 'base')))
          fail(
            root,
            'unsupported-capability',
            'diagram-xmi-root-attribute',
            'Unimplemented XMI wrapper attribute.',
          );
      if (
        Array.from(root.childNodes).some(
          (n) => (n.nodeType === 3 || n.nodeType === 4) && n.nodeValue && trimXmlWhitespace(n.nodeValue),
        )
      )
        fail(
          root,
          'malformed-transport',
          'diagram-xmi-wrapper-text',
          'The wrapper cannot carry unmapped text.',
        );
      for (const child of childElements(root))
        if (child.namespaceURI === X && child.localName === 'Extension') extension(child);
        else object(child);
    } else object(root);
    if (preservation && seen.size !== idMaps.get(resource.uri)!.size)
      xmiError(
        'malformed-transport',
        'diagram-xmi-preservation-ids',
        'Preservation names missing XML definitions.',
      );
  }
  for (const proxy of proxyTypes) {
    const node = nodes.get(key(proxy.target));
    if (node && !bindings.catalog.isSubtypeOf(node.meta, proxy.type))
      xmiError(
        'invalid-model',
        'diagram-xmi-link-type',
        'The resolved target does not conform to the link type annotation.',
        '',
        proxy.source,
        proxy.target.ref,
        proxy.target.resource,
      );
  }
  const target = (address: DiagramXmiAddress) => {
    work.spend();
    const node = nodes.get(key(address.owner));
    if (!node)
      xmiError(
        'malformed-transport',
        'diagram-xmi-preservation-owner',
        'A sidecar address has no definition.',
      );
    let props = node.properties,
      type = node.meta;
    for (const step of address.trail) {
      work.spend();
      const value = props[step.field]?.[step.index];
      if (!value || !isDiagramDataValue(value))
        xmiError(
          'malformed-transport',
          'diagram-xmi-preservation-trail',
          'A sidecar path must select an actual structured DCvalue.',
        );
      props = value.properties as Record<string, UmlDiagramAtom[]>;
      type = value.datatype;
    }
    return { node, props, type };
  };
  if (preservation) {
    const seen = new Set<string>();
    for (const item of preservation.properties) {
      work.spend();
      const { node, props, type } = target(item),
        p = property(codec, type, pk(item.property)),
        at = pk(p.identity),
        token = JSON.stringify([item.owner, item.trail, at]);
      if (seen.has(token))
        xmiError(
          'malformed-transport',
          'diagram-xmi-preservation-duplicate',
          'A sidecar preserves the same field twice.',
        );
      seen.add(token);
      const values = item.values.map(parseUmlDiagramAtom),
        present = Object.hasOwn(props, at);
      let valid = false;
      if (item.reason === 'real-approximation') {
        valid =
          present &&
          values.length === props[at]!.length &&
          values.every(
            (v, n) =>
              v &&
              typeof v === 'object' &&
              'real' in v &&
              !exactBinary64(v.real) &&
              props[at]![n] &&
              typeof props[at]![n] === 'object' &&
              'real' in props[at]![n]! &&
              nativeRealValueKey(binary64Real(v.real) ?? '0') ===
                nativeRealValueKey((props[at]![n] as { real: string }).real),
          );
      } else if (!present) {
        if (item.reason === 'empty') valid = values.length === 0;
        else if (item.reason === 'derived') valid = p.derived;
        else if (item.reason === 'default') valid = diagramXmiDefault(p, values, bindings);
        else if (item.reason === 'association-end')
          valid =
            !bindings.features(type).some((f) => pk(f.property.identity) === at) &&
            codec.fields(type).some((f) => pk(f.identity) === at);
        else if (item.reason === 'opposite') {
          const edge = edges.get(key(node.identity));
          valid =
            !item.trail.length &&
            !!edge &&
            p.opposites.some((q) => pk(q) === pk(edge.property.identity)) &&
            values.length === 1 &&
            !!values[0] &&
            typeof values[0] === 'object' &&
            'ref' in values[0] &&
            key({ resource: values[0].resource ?? node.identity.resource, ref: values[0].ref }) ===
              key(edge.parent.identity);
        }
      }
      if (!valid)
        xmiError(
          'malformed-transport',
          'diagram-xmi-preservation-reason',
          'Suppressed data must have its declared native reason and cannot override XML facts.',
          at,
        );
      props[at] = values;
    }
    for (const item of preservation.inferred) {
      const { node, props } = target({ ...item, trail: [] }),
        p = property(codec, node.meta, pk(item.property));
      if (!p.composite || !props[pk(p.identity)]?.length)
        xmiError(
          'malformed-transport',
          'diagram-xmi-inferred-field',
          'Only a serialized composite basis can be removed as inferred storage.',
        );
      delete props[pk(p.identity)];
    }
    for (const item of preservation.explicitReferences) {
      const { props } = target(item),
        values = props[pk(item.property)];
      if (!values)
        xmiError('malformed-transport', 'diagram-xmi-reference-spelling', 'The represented field is absent.');
      for (const n of item.indexes) {
        const atom = values[n];
        if (
          !atom ||
          typeof atom !== 'object' ||
          !('ref' in atom) ||
          (atom.resource !== undefined && atom.resource !== item.owner.resource)
        )
          xmiError(
            'malformed-transport',
            'diagram-xmi-reference-spelling',
            'Explicit local representation must select a same-resource reference.',
          );
        values[n] = { resource: item.owner.resource, ref: atom.ref };
      }
    }
    const addresses = new Set<string>();
    for (const item of [...preservation.spellings].sort((a, b) => b.trail.length - a.trail.length)) {
      const { node, props, type } = target(item),
        token = JSON.stringify([item.owner, item.trail]);
      if (addresses.has(token))
        xmiError(
          'malformed-transport',
          'diagram-xmi-spelling-duplicate',
          'An address has duplicate spelling metadata.',
        );
      addresses.add(token);
      const entries: [string, UmlDiagramAtom[]][] = [],
        used = new Set<string>();
      for (const field of item.fields) {
        const p = property(codec, type, field.name),
          at = pk(field.property);
        if (
          pk(p.identity) !== at ||
          used.has(at) ||
          !Object.hasOwn(props, at) ||
          ((!node.model || item.trail.length) && !field.name.includes('#'))
        )
          xmiError(
            'malformed-transport',
            'diagram-xmi-field-spelling',
            'Representation names must select their exact known native fields.',
          );
        used.add(at);
        entries.push([field.name, props[at]!]);
      }
      if (Object.keys(props).some((k) => !used.has(k)))
        xmiError(
          'malformed-transport',
          'diagram-xmi-unmapped-preservation',
          'All represented native fields need exactly one original spelling.',
        );
      const renamed = Object.fromEntries(entries);
      for (const k of Object.keys(props)) delete props[k];
      for (const [k, v] of Object.entries(renamed))
        Object.defineProperty(props, k, { value: v, enumerable: true, configurable: true, writable: true });
    }
  }
  const partitions = preservation?.partitions ?? {
      model: bundle.resources
        .filter(
          (r) =>
            [...nodes.values()].some((n) => n.model && n.identity.resource === r.uri) ||
            profileXml?.pending.some((p) => p.identity.resource === r.uri),
        )
        .map((r) => ({
          uri: r.uri,
          elements: [...nodes.values()]
            .filter((n) => n.model && n.identity.resource === r.uri)
            .map((n) => n.identity.ref),
        })),
      diagram: bundle.resources
        .filter((r) => [...nodes.values()].some((n) => !n.model && n.identity.resource === r.uri))
        .map((r) => ({
          uri: r.uri,
          elements: [...nodes.values()]
            .filter((n) => !n.model && n.identity.resource === r.uri)
            .map((n) => n.identity.ref),
        })),
    },
    placed = new Set<string>();
  const resources = (model: boolean) => {
    const used = new Set<string>();
    return (model ? partitions.model : partitions.diagram).map((r) => {
      if (used.has(r.uri) || !bundle.resources.some((b) => b.uri === r.uri))
        xmiError(
          'malformed-transport',
          'diagram-xmi-partition',
          'Canonical resource partitions must match the XML catalog.',
        );
      used.add(r.uri);
      return {
        uri: r.uri,
        elements: r.elements.map((id) => {
          const node = nodes.get(key({ resource: r.uri, ref: id }));
          if (!node || node.model !== model || placed.has(key(node.identity)))
            xmiError(
              'malformed-transport',
              'diagram-xmi-partition',
              'Every XML definition must have exactly one proper canonical partition.',
            );
          placed.add(key(node.identity));
          return {
            id: node.identity.ref,
            metaclass: model ? node.meta.ref : node.meta,
            properties: node.properties,
          };
        }),
      };
    });
  };
  let result = parseUmlDiagramJson({
    format: 'inkstick.uml-diagrams',
    version: 1,
    profile: 'uml-2.5.1-umldi-dd-1.1',
    model: { format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: resources(true) },
    resources: resources(false),
  });
  if (placed.size !== nodes.size)
    xmiError(
      'malformed-transport',
      'diagram-xmi-partition',
      'A source definition is missing from canonical partitions.',
    );
  if (profileXml) {
    const profiled = profileXml.finish(result.model);
    result = parseUmlDiagramJson({ ...result, model: profiled.model });
    origins.push(...profiled.origins);
    diagnostics.push(...profiled.diagnostics);
  }
  new UmlDiagramIndex(result, { maxSteps: work.max }).assertStoredFacets();
  const documentSha256 = umlDiagramXmiDocumentHash(result);
  return immutableData({
    document: result,
    profile: umlDiagramXmiProfile,
    extensions: rawExtensions.map((e) => ({ ...e, documentSha256 })),
    origins,
    diagnostics,
    capabilities: withProfiles ? umlDiagramXmiProfileCapabilities : umlDiagramXmiCapabilities,
    ...(profileXml ? { profileWork: profileXml.snapshot() } : {}),
  });
}
/** Standalone structured DCvalue syntax,without artificial object identities. */
