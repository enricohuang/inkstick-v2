import { createHash } from 'node:crypto';
import {
  profileXmiWork,
  expandedProfileImport,
  completeProfileApplications,
  type NativeProfileXmiWork,
} from './profile-xmi-work.js';
import { z } from 'zod';
import type { Element } from '@xmldom/xmldom';
import { XmlWriter } from '../export/xml.js';
import { getUmlMetamodelCatalog, MetamodelCatalogError, type MetamodelProperty } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import { NativeStoredPropertyIndex, nativeRealValueKey } from './properties.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { NativeProfileXmiWriter, importProfileXmi, type PendingProfileXmi } from './profile-xmi.js';
import {
  parseUmlModelJson,
  readSemanticJson,
  semanticResourceUriSchema,
  semanticAtomSchema,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelAtom,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';
import {
  nativeXmiProfiles,
  getNativeXmiProfileInfo,
  nativeXmiCapabilitiesFor,
  type NativeXmiProfileInfo,
  type NativeXmiBundle,
  type NativeXmiExtension,
  type NativeXmiExportOptions,
  type NativeXmiImport,
  type NativeXmiImportOptions,
  type NativeXmiLimits,
  type NativeXmiOrigin,
  type NativeXmiPreservation,
  type NativeXmiPropertyPreservation,
  type NativeXmiResource,
} from './xmi-types.js';
import {
  binary64Real,
  exactBinary64,
  isNativeDefault,
  isNativeXmlId,
  nativeXmlIds,
  nativeXmiValueKind,
} from './xmi-values.js';
import {
  childElements,
  parseNativeXml,
  validXmlCharacters,
  xmiError,
  xmiLimits,
  xmlSource,
  type XmlSpan,
} from './xmi-xml.js';
import { NativeXmiIdentityIndex } from './xmi-identities.js';

const XML = 'http://www.w3.org/XML/1998/namespace',
  XMLNS = 'http://www.w3.org/2000/xmlns/',
  XSI = 'http://www.w3.org/2001/XMLSchema-instance';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
const key = (identity: UmlModelIdentity) => JSON.stringify([identity.resource, identity.ref]);
const pointer = (name: string) => name.replaceAll('~', '~0').replaceAll('/', '~1');
const xmlSpace = (value: string) => value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '');
const stable = (value: unknown): unknown =>
  Array.isArray(value)
    ? value.map(stable)
    : value && typeof value === 'object'
      ? Object.fromEntries(
          Object.entries(value)
            .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
            .map(([k, v]) => [k, stable(v)]),
        )
      : value;
export const nativeXmiModelHash = (model: UmlModelDocument) =>
  hash(JSON.stringify(stable(parseUmlModelJson(model))));
const identitySchema = z.strictObject({ resource: semanticResourceUriSchema, ref: z.string().min(1) });
const diagnosticSchema = z.strictObject({
  severity: z.enum(['error', 'warning']),
  category: z.enum([
    'malformed-transport',
    'invalid-model',
    'unsupported-capability',
    'unresolved-resource',
    'semantic-variation',
    'migration-loss',
    'inconclusive',
    'edit-conflict',
  ]),
  code: z.string(),
  message: z.string(),
  hint: z.string(),
  path: z.string(),
  resourceUri: z.string().optional(),
  elementId: z.string().optional(),
  relatedElements: z.array(identitySchema).optional(),
  source: z
    .strictObject({
      name: z.string().optional(),
      offset: z.number().optional(),
      line: z.number().optional(),
      column: z.number().optional(),
    })
    .optional(),
});
const preservationSchema = z.strictObject({
  format: z.literal('inkstick.native-xmi-preservation'),
  version: z.literal(1),
  resources: z.array(
    z.strictObject({
      uri: semanticResourceUriSchema,
      documentUri: semanticResourceUriSchema,
      xmlSha256: z.string().regex(/^[a-f0-9]{64}$/),
      identities: z.array(z.strictObject({ id: z.string().min(1), xmlId: z.string().min(1) })),
      elementOrder: z.array(z.string().min(1)),
    }),
  ),
  properties: z.array(
    z.strictObject({
      owner: identitySchema,
      name: z.string().min(1),
      values: z.array(z.unknown()),
      reason: z.enum(['empty', 'derived', 'default', 'opposite', 'real-approximation']),
    }),
  ),
  explicitLocalReferences: z.array(
    z.strictObject({ owner: identitySchema, name: z.string().min(1), index: z.number().int().min(0) }),
  ),
  profileCarrier: z.literal(true).optional(),
  profileCarrierVersion: z.literal(2).optional(),
  profileValues: z
    .array(
      z.strictObject({
        instance: identitySchema,
        property: identitySchema,
        values: z.array(semanticAtomSchema),
        reason: z.enum(['reference-spelling', 'real-approximation']),
      }),
    )
    .optional(),
  profileOrder: z
    .strictObject({
      instances: z.array(identitySchema),
      bindings: z.array(identitySchema),
      tags: z.array(z.strictObject({ instance: identitySchema, properties: z.array(identitySchema) })),
    })
    .optional(),
});
const bundleSchema = z.strictObject({
  format: z.literal('inkstick.uml-xmi-bundle').optional(),
  version: z.literal(1).optional(),
  profile: z.enum(nativeXmiProfiles),
  resources: z.array(
    z.strictObject({
      uri: semanticResourceUriSchema,
      documentUri: semanticResourceUriSchema,
      xml: z.string(),
      sourceName: z.string().optional(),
    }),
  ),
  preservation: preservationSchema.optional(),
  diagnostics: z.array(diagnosticSchema).optional(),
  capabilities: z.unknown().optional(),
});
interface ModelNode {
  identity: UmlModelIdentity;
  element: UmlModelElement;
  path: string;
}
interface MutableNode {
  identity: UmlModelIdentity;
  id: string;
  metaclass: string;
  properties: Map<string, UmlModelAtom[]>;
}
interface Nesting {
  parent: UmlModelIdentity;
  child: UmlModelIdentity;
  property: MetamodelProperty;
}
function dataError(error: unknown, code: string, message: string): never {
  if (error instanceof SemanticDataError) throw error;
  xmiError('unsupported-capability', code, message + (error instanceof Error ? ' ' + error.message : ''));
}
interface ProfileAdmission {
  work?: NativeProfileXmiWork;
  profiles?: NativeProfileApplicationIndex;
  completeApplications?: boolean;
}
function admitted(
  document: UmlModelDocument,
  info: NativeXmiProfileInfo,
  profile?: ProfileAdmission,
): NativeOwnershipIndex {
  if (document.umlVersion !== info.umlVersion)
    xmiError(
      'unsupported-capability',
      'native-xmi-version',
      'This profile maps native UML ' + info.umlVersion + ' only;it is not a migration.',
    );
  new NativeStoredPropertyIndex(document).assertStoredProperties();
  const ownership = new NativeOwnershipIndex(document);
  new NativeReferenceRelations(document);
  if (document.profileData || profile?.completeApplications) {
    const profiles =
      profile?.profiles ??
      new NativeProfileApplicationIndex(document, {
        maxSteps: profile?.work?.maxSteps,
        consumeWork: profile?.work?.spend,
        completeApplications: profile?.completeApplications,
      });
    profiles.assertApplications();
    if (profile) profile.profiles = profiles;
  }
  return ownership;
}
function warning(code: string, message: string, node?: ModelNode, name?: string): SemanticDiagnostic {
  return {
    severity: 'warning',
    category: 'migration-loss',
    code,
    message,
    hint: 'The loss/preservation decision is explicit;complete model/interchange conformance is unverified.',
    path: node ? node.path + '/properties/' + pointer(name ?? '') : '',
    resourceUri: node?.identity.resource,
    elementId: node?.identity.ref,
  };
}
function reference(atom: UmlModelAtom, uri: string): UmlModelIdentity {
  if (!atom || typeof atom !== 'object' || !('ref' in atom))
    xmiError('invalid-model', 'native-xmi-reference', 'A class-valued field requires a reference.');
  return { resource: atom.resource ?? uri, ref: atom.ref };
}
function realAtom(atom: UmlModelAtom): atom is { readonly real: string } {
  return !!atom && typeof atom === 'object' && 'real' in atom;
}
function valueText(atom: UmlModelAtom): string {
  if (typeof atom === 'string') return atom;
  if (typeof atom === 'boolean') return atom ? 'true' : 'false';
  if ('integer' in atom) return atom.integer;
  if ('real' in atom) return atom.real;
  if ('unlimited' in atom) return '*';
  return xmiError('invalid-model', 'native-xmi-scalar', 'A primitive field cannot contain a reference.');
}

/** Encode the native mapping selected by OMG XMI ptc/2014-09-21 §§7.3–7.10. */
export function exportNativeXmi(input: unknown, options: NativeXmiExportOptions): NativeXmiBundle {
  const info = getNativeXmiProfileInfo(options?.profile),
    XMI = info.xmiNamespace,
    UML = info.umlNamespace,
    catalog = getUmlMetamodelCatalog(info.umlVersion);
  const limits = xmiLimits(options.limits),
    document = parseUmlModelJson(input);
  if (Buffer.byteLength(JSON.stringify(document)) > limits.maxBytes)
    xmiError(
      'malformed-transport',
      'xmi-byte-limit',
      'The native source exceeds the explicit codec byte limit.',
    );
  if (
    document.resources.reduce((n, r) => n + r.elements.length, 0) +
      (document.profileData?.instances.length ?? 0) >
    limits.maxElements
  )
    xmiError(
      'malformed-transport',
      'xmi-model-element-limit',
      'The model exceeds the explicit element limit.',
    );
  const work = profileXmiWork(document.profileData?.version === 2, options.maxProfileSteps),
    complete = completeProfileApplications(options.completeApplications),
    profileAdmission: ProfileAdmission | undefined =
      work || complete ? { work, completeApplications: complete } : undefined;
  const ownership = admitted(document, info, profileAdmission),
    nodes = new Map<string, ModelNode>(),
    idMaps = new Map<string, Map<string, string>>(),
    locations = new Map<string, string>();
  for (const [ri, resource] of document.resources.entries()) {
    locations.set(resource.uri, 'file:///inkstick-xmi/resource-' + ri + '.xmi');
    idMaps.set(
      resource.uri,
      nativeXmlIds([
        ...resource.elements.map((e) => e.id),
        ...(document.profileData?.instances.filter((s) => s.resource === resource.uri).map((s) => s.id) ??
          []),
      ]),
    );
    for (const [ei, element] of resource.elements.entries()) {
      const identity = { resource: resource.uri, ref: element.id };
      nodes.set(key(identity), { identity, element, path: '/resources/' + ri + '/elements/' + ei });
    }
  }
  const properties: NativeXmiPropertyPreservation[] = [],
    explicitLocalReferences: NativeXmiPreservation['explicitLocalReferences'][number][] = [],
    diagnostics: SemanticDiagnostic[] = [];
  const profileXml = document.profileData
    ? new NativeProfileXmiWriter(
        document,
        options,
        diagnostics,
        profileAdmission ? { index: profileAdmission.profiles, work } : undefined,
      )
    : undefined;
  const candidates = new Map<string, Nesting[]>(),
    nesting = new Map<string, Nesting>();
  for (const node of nodes.values())
    for (const [name, values] of Object.entries(node.element.properties)) {
      const p = catalog.property(node.element.metaclass, name);
      if (p.composite && !p.derived)
        for (const atom of values) {
          const child = reference(atom, node.identity.resource),
            owner = ownership.ownerOf(child);
          if (owner && key(owner) === key(node.identity)) {
            const list = candidates.get(key(child)) ?? [];
            list.push({ parent: node.identity, child, property: p });
            candidates.set(key(child), list);
          }
        }
      for (const [index, atom] of values.entries())
        if (atom && typeof atom === 'object' && 'ref' in atom && atom.resource === node.identity.resource)
          explicitLocalReferences.push({ owner: node.identity, name, index });
    }
  const contributes = (a: MetamodelProperty, b: MetamodelProperty) => {
    const queue = [...a.subsets, ...a.redefines],
      seen = new Set<string>();
    for (let i = 0; i < queue.length; i++) {
      const id = queue[i]!;
      if (id === b.definition.id) return true;
      if (seen.has(id)) continue;
      seen.add(id);
      const p = catalog.propertyById(id);
      queue.push(...p.subsets, ...p.redefines);
    }
    return false;
  };
  for (const [id, list] of candidates) {
    const preferred = list.filter((a) => !list.some((b) => a !== b && contributes(b.property, a.property)));
    preferred.sort((a, b) =>
      a.property.name < b.property.name ? -1 : a.property.name > b.property.name ? 1 : 0,
    );
    nesting.set(id, preferred[0] ?? list[0]!);
  }
  const modelSha = nativeXmiModelHash(document),
    extensions = new Map<string, NativeXmiExtension[]>();
  const closeExtension = (extension: NativeXmiExtension): string => {
    const contextWriter = new XmlWriter({
      format: 'vendor namespace context',
      maxBytes: limits.maxBytes,
      maxDepth: limits.maxDepth,
      invalid: (path) =>
        xmiError(
          'malformed-transport',
          'invalid-vendor-namespace',
          'A vendor namespace is not XML-representable.',
          path,
        ),
    });
    const bindings = Object.fromEntries(
      Object.entries(extension.namespaces)
        .filter(([prefix]) => prefix !== 'xml')
        .map(([prefix, uri]) => [prefix ? 'xmlns:' + prefix : 'xmlns', uri]),
    );
    const opening = '<context' + contextWriter.attributes(bindings, '') + '>',
      wrapped = opening + extension.xml + '</context>';
    const wrapper = parseNativeXml(wrapped, '<vendor-extension-context>', {
      ...limits,
      maxBytes: limits.maxBytes + Buffer.byteLength(opening) + 10,
      maxDepth: limits.maxDepth + 1,
      maxXmlNodes: limits.maxXmlNodes + 1,
    }).document.documentElement!;
    const children = childElements(wrapper);
    if (children.length !== 1 || children[0]!.namespaceURI !== XMI || children[0]!.localName !== 'Extension')
      xmiError(
        'malformed-transport',
        'invalid-vendor-extension',
        'A passive record must contain exactly one xmi:Extension.',
      );
    const root = children[0]!,
      match = /^<([^\s/>]+)/.exec(extension.xml);
    if (!match || match[1] !== root.tagName)
      xmiError(
        'malformed-transport',
        'invalid-vendor-extension',
        'A passive record must start at its Extension root.',
      );
    const declarations = Object.entries(extension.namespaces).filter(
      ([prefix]) => prefix !== 'xml' && !root.hasAttribute(prefix ? 'xmlns:' + prefix : 'xmlns'),
    );
    const at = 1 + root.tagName.length;
    return (
      extension.xml.slice(0, at) +
      contextWriter.attributes(
        Object.fromEntries(declarations.map(([prefix, uri]) => [prefix ? 'xmlns:' + prefix : 'xmlns', uri])),
        '',
      ) +
      extension.xml.slice(at)
    );
  };
  for (const extension of options.extensions ?? []) {
    if (
      !document.resources.some((r) => r.uri === extension.resource) ||
      (extension.owner && !nodes.has(key({ resource: extension.resource, ref: extension.owner })))
    )
      xmiError('migration-loss', 'opaque-anchor-missing', 'An opaque extension anchor no longer exists.');
    const changed = extension.modelSha256 !== modelSha,
      decision = options.extensionDecision ?? 'reject';
    if (changed && decision === 'reject')
      xmiError(
        'migration-loss',
        'opaque-anchor-changed',
        'The model changed since an opaque extension was anchored.',
      );
    if (changed && decision === 'drop') {
      if (options.lossMode !== 'allow')
        xmiError(
          'migration-loss',
          'opaque-drop-requires-loss-mode',
          'Dropping an opaque extension requires explicit allow loss mode.',
        );
      diagnostics.push(
        warning(
          'opaque-extension-dropped',
          'Dropped opaque vendor data after an explicit changed-model decision.',
        ),
      );
      continue;
    }
    if (changed)
      diagnostics.push({
        ...warning(
          'opaque-anchor-preserved',
          'Explicitly retained opaque vendor data after a model change;its semantics are unverified.',
        ),
        category: 'semantic-variation',
      });
    const closed = closeExtension(extension),
      fragment = parseNativeXml(closed, '<vendor-extension>', limits).document.documentElement!;
    if (fragment.namespaceURI !== XMI || fragment.localName !== 'Extension')
      xmiError(
        'malformed-transport',
        'invalid-vendor-extension',
        'A passive record must contain exactly one xmi:Extension.',
      );
    const anchor = JSON.stringify([extension.resource, extension.owner ?? null]),
      list = extensions.get(anchor) ?? [];
    list.push({ ...extension, xml: closed });
    extensions.set(anchor, list);
  }
  const serialized: NativeXmiResource[] = [];
  let totalBytes = 0;
  for (const resource of document.resources) {
    const writer = new XmlWriter({
      format: 'native XMI',
      maxBytes: limits.maxBytes,
      maxDepth: limits.maxDepth,
      invalid: (path) =>
        xmiError(
          'migration-loss',
          'xml-unrepresentable-string',
          'A canonical String contains a character forbidden by XML1.0.',
          path,
        ),
    });
    const emit = (depth: number, line: string, path = '') => {
      try {
        writer.emit(depth, line);
      } catch (error) {
        if (error instanceof RangeError)
          xmiError(
            'malformed-transport',
            depth > limits.maxDepth ? 'xmi-depth-limit' : 'xmi-byte-limit',
            error.message,
            path,
          );
        throw error;
      }
    };
    const attrs = (values: Record<string, string | undefined>, path = '') => writer.attributes(values, path);
    const emitExtensions = (owner: string | undefined, depth: number) => {
      for (const e of extensions.get(JSON.stringify([resource.uri, owner ?? null])) ?? []) {
        emit(depth, e.xml);
      }
    };
    // XMI ptc/2014-09-21 §§7.6.1–7.6.3 and 7.8.5–7.8.6 distinguish
    // nested definitions from references. Only the owning composite emits
    // a local definition. Other relationships use idref or a document href.
    const emitted = new Set<string>();
    const writeNode = (identity: UmlModelIdentity, tag: string, depth: number) => {
      const node = nodes.get(key(identity))!;
      if (emitted.has(identity.ref))
        xmiError('invalid-model', 'duplicate-native-definition', 'A model element would be defined twice.');
      emitted.add(identity.ref);
      const scalar: Record<string, string | undefined> = {
          'xmi:id': idMaps.get(resource.uri)!.get(identity.ref),
          'xmi:type': tag.startsWith('uml:') ? undefined : 'uml:' + node.element.metaclass,
        },
        fields: { p: MetamodelProperty; name: string; values: readonly UmlModelAtom[]; kind: string }[] = [];
      for (const [name, values] of Object.entries(node.element.properties)) {
        const p = catalog.property(node.element.metaclass, name),
          kind = nativeXmiValueKind(p, catalog);
        if (kind === 'Unsupported')
          xmiError(
            'unsupported-capability',
            'native-xmi-field-type',
            'A native property type has no XMI mapping.',
            node.path + '/properties/' + pointer(name),
          );
        const parent = nesting.get(key(identity)),
          isDefaultLiteral = parent?.property.definition.id === 'Property-defaultValue';
        const opposite =
          parent &&
          p.opposites.some((id) => id === parent.property.definition.id) &&
          values.length === 1 &&
          key(reference(values[0]!, resource.uri)) === key(parent.parent);
        let reason: NativeXmiPropertyPreservation['reason'] | undefined = !values.length
          ? 'empty'
          : p.derived
            ? 'derived'
            : opposite
              ? 'opposite'
              : !isDefaultLiteral && isNativeDefault(p, values, catalog)
                ? 'default'
                : undefined;
        if (reason) {
          properties.push({ owner: identity, name, values, reason });
          continue;
        }
        if (kind === 'Real' && values.some((v) => realAtom(v) && !exactBinary64(v.real))) {
          if (options.lossMode !== 'allow')
            xmiError(
              'migration-loss',
              'real-binary64-loss',
              'The exact native Real is not representable as XSD double.',
              node.path + '/properties/' + pointer(name),
            );
          if (values.some((v) => realAtom(v) && binary64Real(v.real) === undefined))
            xmiError(
              'migration-loss',
              'real-binary64-range',
              'The native Real is outside finite XSD double range.',
              node.path + '/properties/' + pointer(name),
            );
          properties.push({ owner: identity, name, values, reason: 'real-approximation' });
          diagnostics.push(
            warning(
              'real-binary64-approximation',
              'The standard XML double approximates the original exact Real;the original is retained in typed preservation metadata.',
              node,
              name,
            ),
          );
        }
        if (kind !== 'Reference' && p.upper === 1) scalar[name] = valueText(values[0]!);
        else fields.push({ p, name, values, kind });
      }
      emit(depth, '<' + tag + attrs(scalar, node.path) + '>', node.path);
      for (const { name, p, values, kind } of fields)
        for (const atom of values) {
          if (kind !== 'Reference') {
            emit(
              depth + 1,
              '<' +
                name +
                '>' +
                writer.escape(valueText(atom), node.path + '/properties/' + pointer(name)) +
                '</' +
                name +
                '>',
            );
            continue;
          }
          const target = reference(atom, resource.uri),
            edge = nesting.get(key(target));
          if (
            p.composite &&
            target.resource === resource.uri &&
            edge?.property.definition.id === p.definition.id &&
            key(edge.parent) === key(identity)
          ) {
            writeNode(target, name, depth + 1);
          } else {
            const xmlId = idMaps.get(target.resource)?.get(target.ref);
            if (!xmlId)
              xmiError(
                'unresolved-resource',
                'xmi-target-unavailable',
                'A reference target has no explicit XML identity.',
              );
            const link =
              target.resource === resource.uri
                ? { 'xmi:idref': xmlId }
                : {
                    href:
                      locations.get(target.resource)!.split('/').at(-1)! + '#' + encodeURIComponent(xmlId),
                  };
            emit(depth + 1, '<' + name + attrs(link, node.path + '/properties/' + pointer(name)) + '/>');
          }
        }
      emitExtensions(identity.ref, depth + 1);
      emit(depth, '</' + tag + '>', node.path);
    };
    emit(0, '<?xml version="1.0" encoding="UTF-8"?>');
    emit(0, '<xmi:XMI' + attrs({ 'xmlns:xmi': XMI, 'xmlns:uml': UML, ...profileXml?.namespaces }) + '>');
    for (const element of resource.elements) {
      const identity = { resource: resource.uri, ref: element.id },
        edge = nesting.get(key(identity));
      if (!edge || edge.parent.resource !== resource.uri) writeNode(identity, 'uml:' + element.metaclass, 1);
    }
    if (emitted.size !== resource.elements.length)
      xmiError(
        'invalid-model',
        'unserialized-native-element',
        'A native element was not reachable through a serializable containment basis.',
      );
    profileXml?.write(
      resource.uri,
      writer,
      emit,
      (id) => idMaps.get(id.resource)!.get(id.ref)!,
      (target, from) => {
        const xmlId = idMaps.get(target.resource)?.get(target.ref);
        if (!xmlId)
          xmiError(
            'unresolved-resource',
            'xmi-target-unavailable',
            'A profile value/base target has no XML identity.',
          );
        return target.resource === from
          ? { 'xmi:idref': xmlId }
          : { href: locations.get(target.resource)!.split('/').at(-1)! + '#' + encodeURIComponent(xmlId) };
      },
    );
    emitExtensions(undefined, 1);
    emit(0, '</xmi:XMI>');
    const xml = writer.toString();
    totalBytes += Buffer.byteLength(xml);
    if (totalBytes > limits.maxBytes)
      xmiError(
        'malformed-transport',
        'xmi-byte-limit',
        'The complete resource set exceeds the explicit XML byte limit.',
      );
    // Raw extension subtrees contribute their full depth/node count, not merely
    // the depth of the line at which the writer inserts them.
    parseNativeXml(xml, locations.get(resource.uri)!, limits);
    serialized.push({ uri: resource.uri, documentUri: locations.get(resource.uri)!, xml });
  }
  const preservation: NativeXmiPreservation = {
    format: 'inkstick.native-xmi-preservation',
    version: 1,
    resources: serialized.map((r) => ({
      uri: r.uri,
      documentUri: r.documentUri,
      xmlSha256: hash(r.xml),
      identities: [...idMaps.get(r.uri)!].map(([id, xmlId]) => ({ id, xmlId })),
      elementOrder: document.resources.find((s) => s.uri === r.uri)!.elements.map((e) => e.id),
    })),
    properties,
    explicitLocalReferences,
    ...(profileXml
      ? {
          profileCarrier: true,
          ...(document.profileData!.version === 2 ? { profileCarrierVersion: 2 as const } : {}),
          profileValues: profileXml.values,
          profileOrder: {
            instances: document.profileData!.instances.map((s) => ({ resource: s.resource, ref: s.id })),
            bindings: document.profileData!.bindings.map((b) => b.application),
            tags: document.profileData!.instances.map((s) => ({
              instance: { resource: s.resource, ref: s.id },
              properties: s.values.map((v) => v.property),
            })),
          },
        }
      : {}),
  };
  return immutableData({
    format: 'inkstick.uml-xmi-bundle',
    version: 1,
    profile: info.id,
    resources: serialized,
    preservation,
    diagnostics,
    capabilities: nativeXmiCapabilitiesFor(info),
  });
}

/** Import explicit XML resources only. No file,network or opaque-code execution. */
export function importNativeXmi(input: unknown, options: NativeXmiImportOptions = {}): NativeXmiImport {
  const value = readSemanticJson(input),
    info = getNativeXmiProfileInfo(
      value && typeof value === 'object' && 'profile' in value ? value.profile : undefined,
    );
  const XMI = info.xmiNamespace,
    UML = info.umlNamespace,
    catalog = getUmlMetamodelCatalog(info.umlVersion);
  const parsed = bundleSchema.safeParse(value);
  if (!parsed.success)
    xmiError(
      'malformed-transport',
      'native-xmi-bundle-shape',
      parsed.error.issues.map((i) => i.message).join('; '),
    );
  const bundle = parsed.data,
    limits = xmiLimits(options.limits),
    preservation = bundle.preservation as NativeXmiPreservation | undefined;
  if (preservation?.profileCarrierVersion === 2 && !preservation.profileCarrier)
    xmiError(
      'malformed-transport',
      'profile-carrier-preservation',
      'A preserved carrier version requires its source-bound carrier marker.',
    );
  const expanded = expandedProfileImport(options.expandedProfiles, preservation?.profileCarrierVersion),
    work = profileXmiWork(expanded, options.maxProfileSteps),
    complete = completeProfileApplications(options.completeApplications);
  if (expanded && info.umlVersion !== '2.5.1')
    xmiError(
      'unsupported-capability',
      'profile-native-version',
      'Expanded profile XML requires the exact native2.5.1profile;no edition relabeling is applied.',
    );
  if (bundle.resources.reduce((n, r) => n + Buffer.byteLength(r.xml), 0) > limits.maxBytes)
    xmiError(
      'malformed-transport',
      'xmi-byte-limit',
      'The resource set exceeds the explicit XML byte limit.',
    );
  const resources = new Map<string, NativeXmiResource>(),
    documentUris = new Map<string, NativeXmiResource>(),
    maps = new Map<string, Map<string, string>>();
  const normalized = (uri: string): string => {
    try {
      return new URL(uri).href;
    } catch {
      return xmiError('malformed-transport', 'invalid-document-uri', 'An XML document URI must be absolute.');
    }
  };
  for (const resource of bundle.resources) {
    const address = normalized(resource.documentUri);
    if (new URL(address).hash)
      xmiError('malformed-transport', 'fragment-document-uri', 'A document URI cannot contain a fragment.');
    if (resources.has(resource.uri) || documentUris.has(address))
      xmiError(
        'malformed-transport',
        'duplicate-xmi-resource',
        'Resource identities and XML document addresses must be unique.',
      );
    resources.set(resource.uri, resource);
    documentUris.set(address, resource);
    if (preservation) {
      const meta = preservation.resources.filter((r) => r.uri === resource.uri);
      if (
        meta.length !== 1 ||
        meta[0]!.documentUri !== resource.documentUri ||
        meta[0]!.xmlSha256 !== hash(resource.xml)
      )
        xmiError(
          'migration-loss',
          'preservation-source-changed',
          'The preservation manifest does not match these exact XML resources;reimport primary XML or rebind explicitly.',
        );
      const ids = meta[0]!.identities,
        expected = nativeXmlIds(ids.map((i) => i.id));
      if (
        new Set(ids.map((i) => i.id)).size !== ids.length ||
        new Set(ids.map((i) => i.xmlId)).size !== ids.length ||
        ids.some((i) => expected.get(i.id) !== i.xmlId)
      )
        xmiError(
          'malformed-transport',
          'preservation-id-map',
          'Preservation requires the exact bijective ID encoding.',
        );
      maps.set(resource.uri, new Map(ids.map((i) => [i.xmlId, i.id])));
    }
  }
  if (preservation && preservation.resources.length !== resources.size)
    xmiError(
      'malformed-transport',
      'preservation-resource-map',
      'Preservation resources do not match the XML resource set.',
    );
  if (options.identities !== undefined && info.umlVersion !== '2.5.1')
    xmiError(
      'unsupported-capability',
      'xmi-identity-native-version',
      'Explicit identity reconciliation requires the exact native2.5.1profile;legacy profiles retain their original behavior.',
    );
  const identities =
    options.identities === undefined
      ? undefined
      : new NativeXmiIdentityIndex(bundle.resources, limits, options.identities);
  const records = new Map<string, MutableNode[]>(),
    nodes = new Map<string, MutableNode>(),
    xmlIds = new Map<string, Set<string>>(),
    nesting: Nesting[] = [],
    rawExtensions: { resource: string; owner?: string; xml: string; namespaces: Record<string, string> }[] =
      [];
  const uses: { node: MutableNode; property: string; index: number; source: NativeXmiOrigin['source'] }[] =
      [],
    nodeOrigins = new Map<string, NativeXmiOrigin['source']>();
  const proxyTypes: { target: UmlModelIdentity; expected: string; source: NativeXmiOrigin['source'] }[] = [];
  const profileObjects: PendingProfileXmi[] = [],
    profileOrigins: NativeXmiOrigin[] = [];
  let modelElements = 0;
  for (const resource of bundle.resources) {
    const name = resource.sourceName ?? resource.documentUri,
      { document, spans } =
        identities?.documents.get(resource.uri) ?? parseNativeXml(resource.xml, name, limits),
      root = document.documentElement!,
      list: MutableNode[] = [];
    records.set(resource.uri, list);
    xmlIds.set(resource.uri, new Set());
    const origin = (e: Element) => xmlSource(resource.xml, name, spans.get(e)!.start);
    const fail = (
      e: Element,
      category: SemanticDiagnostic['category'],
      code: string,
      message: string,
    ): never =>
      xmiError(
        category,
        code,
        message,
        '',
        origin(e),
        e.getAttributeNS(XMI, 'id') ?? undefined,
        resource.uri,
      );
    const descriptor = (node: MutableNode, field: string, e: Element): MetamodelProperty => {
      try {
        return catalog.property(node.metaclass, field);
      } catch (error) {
        return fail(
          e,
          'unsupported-capability',
          'unknown-native-xmi-property',
          error instanceof Error ? error.message : 'Unknown native property.',
        );
      }
    };
    const add = (node: MutableNode, p: string, atom: UmlModelAtom | undefined, e: Element) => {
      const values = node.properties.get(p) ?? [];
      if (atom !== undefined) {
        uses.push({ node, property: p, index: values.length, source: origin(e) });
        values.push(atom);
      }
      node.properties.set(p, values);
    };
    const namespaces = (e: Element) => {
      const context = new Map<string, string>(),
        parents: Element[] = [];
      let at: Element | null = e;
      while (at) {
        parents.push(at);
        at = at.parentNode?.nodeType === 1 ? (at.parentNode as Element) : null;
      }
      for (const parent of parents.reverse())
        for (const a of Array.from(parent.attributes))
          if (a.namespaceURI === XMLNS)
            context.set(a.name === 'xmlns' ? '' : (a.localName ?? a.name), a.value);
      return Object.fromEntries(context);
    };
    const extension = (e: Element, owner?: string) => {
      rawExtensions.push({
        resource: resource.uri,
        owner,
        xml: resource.xml.slice(spans.get(e)!.start, spans.get(e)!.end),
        namespaces: namespaces(e),
      });
    };
    const base = (e: Element): string => {
      const parents: Element[] = [];
      let at: Element | null = e;
      while (at) {
        parents.push(at);
        at = at.parentNode?.nodeType === 1 ? (at.parentNode as Element) : null;
      }
      let uri = resource.documentUri;
      for (const p of parents.reverse()) {
        const v = p.getAttributeNS(XML, 'base');
        if (v !== null)
          try {
            uri = new URL(v, uri).href;
          } catch {
            fail(p, 'malformed-transport', 'invalid-xml-base', 'An xml:base value is not a resolvable URI.');
          }
      }
      return uri;
    };
    const ref = (e: Element, idref: string | null, href: string | null): UmlModelReference => {
      if ((idref !== null) === (href !== null))
        return fail(e, 'malformed-transport', 'xmi-reference-form', 'Use exactly one local idref or href.');
      let target = resource,
        id = idref === null ? '' : xmlSpace(idref);
      if (href !== null) {
        let link: URL;
        try {
          link = new URL(href, base(e));
        } catch {
          return fail(e, 'malformed-transport', 'invalid-xmi-href', 'The href is not a resolvable URI.');
        }
        try {
          id = decodeURIComponent(link!.hash.slice(1));
        } catch {
          return fail(
            e,
            'malformed-transport',
            'invalid-xmi-fragment',
            'The href fragment has invalid URI encoding.',
          );
        }
        link!.hash = '';
        target = documentUris.get(link!.href)!;
        if (!target)
          return fail(
            e,
            'unresolved-resource',
            'xmi-document-unavailable',
            'The referenced XML document is not in the explicit catalog: ' + link!.href,
          );
      }
      if (identities && href !== null && id.startsWith('xpointer('))
        id = identities.uuidFragment(
          resource,
          e,
          target,
          id,
          (xmlId) => maps.get(target.uri)?.get(xmlId) ?? xmlId,
        );
      else identities?.xmlReference(resource, e, target, id);
      if (!isNativeXmlId(id))
        return fail(
          e,
          id.startsWith('xpointer(') || id.startsWith('element(')
            ? 'unsupported-capability'
            : 'malformed-transport',
          'unsupported-xmi-fragment',
          'The link requires an XML ID;XPointer schemes are not implemented.',
        );
      const mapped = maps.get(target.uri)?.get(id) ?? id;
      return target.uri === resource.uri ? { ref: mapped } : { resource: target.uri, ref: mapped };
    };
    const scalar = (text: string, p: MetamodelProperty, e: Element): UmlModelAtom => {
      const kind = nativeXmiValueKind(p, catalog),
        trim = xmlSpace(text);
      if (kind === 'String' || kind === 'Enumeration') return text;
      if (kind === 'Boolean') {
        if (trim === 'true' || trim === '1') return true;
        if (trim === 'false' || trim === '0') return false;
      }
      if (kind === 'Integer' && /^[+-]?\d+$/.test(trim)) return { integer: BigInt(trim).toString() };
      if (kind === 'UnlimitedNatural') {
        if (text === '*') return { unlimited: '*' };
        if (/^\+?\d+$/.test(text)) return { integer: BigInt(text).toString() };
      }
      if (kind === 'Real' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(trim)) {
        const exact = binary64Real(trim);
        if (exact === undefined)
          return fail(
            e,
            'invalid-model',
            'xmi-real-range',
            'The XML double does not denote a finite native Real.',
          );
        return { real: exactBinary64(trim) ? trim : exact };
      }
      return fail(
        e,
        kind === 'Unsupported' ? 'unsupported-capability' : 'invalid-model',
        'xmi-primitive-value',
        'Invalid or unsupported lexical value for ' + p.definition.id + '.',
      );
    };
    const annotation = (e: Element, declared: string): string => {
      const parts = xmlSpace(declared).split(':'),
        prefix = parts.length === 2 ? parts[0]! : null,
        local = parts.at(-1)!;
      if (parts.length > 2 || e.lookupNamespaceURI(prefix) !== UML)
        return fail(
          e,
          'unsupported-capability',
          'unsupported-native-xmi-type-namespace',
          'xmi:type must bind to the exact native UML namespace.',
        );
      try {
        catalog.metaclass(local);
      } catch (error) {
        return fail(
          e,
          'unsupported-capability',
          'unknown-native-xmi-metaclass',
          error instanceof Error ? error.message : 'Unknown native type.',
        );
      }
      return local;
    };
    const annotatedType = (e: Element): string | undefined => {
      const first = e.getAttributeNS(XMI, 'type'),
        second = e.getAttributeNS(XSI, 'type');
      const a = first === null ? undefined : annotation(e, first),
        b = second === null ? undefined : annotation(e, second);
      if (a !== undefined && b !== undefined && a !== b)
        return fail(
          e,
          'invalid-model',
          'conflicting-native-xmi-types',
          'xmi:type and xsi:type describe different native types.',
        );
      return a ?? b;
    };
    const type = (e: Element, expected?: string): string => {
      const actual = annotatedType(e) ?? expected;
      if (!actual)
        return fail(
          e,
          'invalid-model',
          'native-xmi-type-required',
          'A concrete native xmi:type is required for this abstract property.',
        );
      try {
        catalog.requireConcreteMetaclass(actual);
        if (expected && !catalog.isSubtypeOf(actual, expected))
          return fail(
            e,
            'invalid-model',
            'native-xmi-type-conformance',
            'The concrete XML type does not conform to its property/root type.',
          );
      } catch (error) {
        if (error instanceof SemanticDataError) throw error;
        return fail(
          e,
          error instanceof MetamodelCatalogError && error.code === 'abstract-metaclass'
            ? 'invalid-model'
            : 'unsupported-capability',
          error instanceof MetamodelCatalogError ? error.code : 'unknown-native-xmi-metaclass',
          error instanceof Error ? error.message : 'Unknown metaclass.',
        );
      }
      return actual;
    };
    const readNode = (
      e: Element,
      expected?: string,
      container?: { parent: UmlModelIdentity; property: MetamodelProperty },
    ): MutableNode => {
      if (++modelElements > limits.maxElements)
        return fail(
          e,
          'malformed-transport',
          'xmi-model-element-limit',
          'The model exceeds the explicit element limit.',
        );
      const rawId = e.getAttributeNS(XMI, 'id'),
        xmlId = rawId === null ? null : xmlSpace(rawId);
      let synthetic: string | undefined, concrete: string | undefined;
      if (xmlId === null) {
        if (!identities?.anonymousContained || !container)
          return fail(
            e,
            'unsupported-capability',
            'anonymous-xmi-definition-unavailable',
            'This standard anonymous definition requires an identity-allocation adapter;it is not malformed XML.',
          );
        if (preservation)
          return fail(
            e,
            'migration-loss',
            'anonymous-xmi-preservation-unavailable',
            'A source-bound XMLIDpreservation map cannot overlay a definition without an XMLID;import primary XMLwith explicit anonymous allocation.',
          );
        concrete = type(e, expected);
        synthetic = identities.anonymousId(resource, e, container.parent, container.property.definition.id);
      } else {
        if (!xmlId || !isNativeXmlId(xmlId))
          return fail(
            e,
            'malformed-transport',
            'invalid-xmi-id',
            'Every model definition requires a valid nonempty XML ID.',
          );
        if (xmlIds.get(resource.uri)!.has(xmlId))
          return fail(
            e,
            'malformed-transport',
            'duplicate-xmi-id',
            'An XML ID is defined twice in one resource.',
          );
        xmlIds.get(resource.uri)!.add(xmlId);
        if (preservation && !maps.get(resource.uri)!.has(xmlId))
          return fail(
            e,
            'malformed-transport',
            'preservation-id-map',
            'A model definition has no preservation identity.',
          );
      }
      const id = synthetic ?? maps.get(resource.uri)?.get(xmlId!) ?? xmlId!,
        identity = { resource: resource.uri, ref: id },
        node: MutableNode = { identity, id, metaclass: concrete ?? type(e, expected), properties: new Map() };
      identities?.definition(resource, e, identity);
      if (
        Array.from(e.childNodes).some(
          (n) => (n.nodeType === 3 || n.nodeType === 4) && n.nodeValue && xmlSpace(n.nodeValue),
        )
      )
        return fail(
          e,
          'malformed-transport',
          'unexpected-model-text',
          'A model object cannot contain unmapped character data.',
        );
      list.push(node);
      nodes.set(key(identity), node);
      nodeOrigins.set(key(identity), origin(e));
      for (const a of Array.from(e.attributes)) {
        if (
          a.namespaceURI === XMLNS ||
          (a.namespaceURI === XMI &&
            (['id', 'type', 'label'].includes(a.localName ?? a.name) ||
              (identities && a.localName === 'uuid'))) ||
          (a.namespaceURI === XSI && a.localName === 'type') ||
          (a.namespaceURI === XML && ['base', 'space'].includes(a.localName ?? a.name))
        )
          continue;
        if (a.namespaceURI)
          return fail(
            e,
            'unsupported-capability',
            'unsupported-xmi-attribute',
            'Unsupported standard/transport attribute ' + a.name + '.',
          );
        if (a.name === 'href')
          return fail(
            e,
            'unsupported-capability',
            'xmi-object-proxy-unavailable',
            'Object-definition proxies with cached IDs/attributes are not implemented.',
          );
        const p = descriptor(node, a.name, e),
          kind = nativeXmiValueKind(p, catalog);
        if (kind === 'Reference')
          for (const id of xmlSpace(a.value)
            .split(/[ \t\r\n]+/)
            .filter(Boolean))
            add(node, a.name, ref(e, id, null), e);
        else {
          if (p.upper !== 1)
            return fail(
              e,
              'malformed-transport',
              'multivalue-primitive-attribute',
              'A multivalued primitive field requires repeated XML elements.',
            );
          add(node, a.name, scalar(a.value, p, e), e);
        }
      }
      const nil = new Set<string>();
      for (const child of childElements(e)) {
        if (child.namespaceURI === XMI && child.localName === 'Extension') {
          extension(child, id);
          continue;
        }
        if (child.namespaceURI && child.namespaceURI !== UML)
          return fail(
            child,
            'unsupported-capability',
            'unsupported-native-property-namespace',
            'A property is outside the native UML namespace.',
          );
        const name = child.localName ?? child.tagName,
          p = descriptor(node, name, child),
          kind = nativeXmiValueKind(p, catalog),
          idref = child.getAttributeNS(XMI, 'idref'),
          href = child.getAttribute('href');
        const linkedHref = identities ? child.getAttributeNS('http://www.w3.org/1999/xlink', 'href') : null;
        if (href !== null && linkedHref !== null)
          return fail(child, 'malformed-transport', 'xmi-reference-form', 'Use exactly one href attribute.');
        if (child.getAttributeNS(XSI, 'nil') === 'true' || child.getAttributeNS(XSI, 'nil') === '1') {
          if (childElements(child).length || child.textContent?.length || node.properties.has(name))
            return fail(
              child,
              'unsupported-capability',
              'nil-collection-unavailable',
              'Mixed/repeated nil values are not representable by the canonical atom format.',
            );
          nil.add(name);
          add(node, name, undefined, child);
          continue;
        }
        if (nil.has(name))
          return fail(
            child,
            'unsupported-capability',
            'nil-collection-unavailable',
            'A nil value cannot be mixed with collection values.',
          );
        if (kind === 'Reference') {
          if (idref !== null || href !== null || linkedHref !== null) {
            if (childElements(child).length || xmlSpace(child.textContent ?? ''))
              return fail(
                child,
                'malformed-transport',
                'xmi-proxy-contents',
                'A reference proxy cannot contain model contents.',
              );
            for (const a of Array.from(child.attributes))
              if (
                a.namespaceURI !== XMLNS &&
                !(a.namespaceURI === XMI && ['idref', 'type'].includes(a.localName ?? a.name)) &&
                !(a.namespaceURI === XSI && a.localName === 'type') &&
                !(a.namespaceURI === XML && a.localName === 'base') &&
                !(a.namespaceURI === null && a.name === 'href') &&
                !(
                  identities &&
                  a.namespaceURI === 'http://www.w3.org/1999/xlink' &&
                  (a.localName === 'href' || (a.localName === 'type' && a.value === 'simple'))
                )
              )
                return fail(
                  child,
                  'unsupported-capability',
                  'unsupported-xmi-proxy-attribute',
                  'The proxy attribute ' + a.name + ' requires an implemented preservation/identity adapter.',
                );
            const target = ref(child, idref, href ?? linkedHref),
              cachedType = annotatedType(child);
            add(node, name, target, child);
            if (cachedType)
              proxyTypes.push({
                target: { resource: target.resource ?? resource.uri, ref: target.ref },
                expected: cachedType,
                source: origin(child),
              });
          } else {
            if (!p.composite)
              return fail(
                child,
                'unsupported-capability',
                'inline-noncontainment-definition',
                'A noncontainment property requires an idref/href.',
              );
            const target = readNode(child, p.typeReference, { parent: identity, property: p });
            add(node, name, { ref: target.id }, child);
            nesting.push({ parent: identity, child: target.identity, property: p });
          }
        } else {
          if (childElements(child).length)
            return fail(
              child,
              'malformed-transport',
              'primitive-property-contents',
              'A primitive value cannot contain XML elements.',
            );
          for (const a of Array.from(child.attributes))
            if (
              a.namespaceURI !== XMLNS &&
              !(a.namespaceURI === XML && a.localName === 'space') &&
              !(a.namespaceURI === XSI && a.localName === 'nil')
            )
              return fail(
                child,
                'unsupported-capability',
                'primitive-value-attribute',
                'A primitive value contains an unsupported XML attribute.',
              );
          add(node, name, scalar(child.textContent ?? '', p, child), child);
        }
      }
      return node;
    };
    const rootObject = (e: Element) => {
      if (e.namespaceURI !== UML) {
        if (info.umlVersion !== '2.5.1')
          return fail(
            e,
            'unsupported-capability',
            'unsupported-native-model-namespace',
            'Applied profiles are supported only for native UML2.5.1; releases are not aliased.',
          );
        if (++modelElements > limits.maxElements)
          return fail(
            e,
            'malformed-transport',
            'xmi-model-element-limit',
            'Native and profile instances exceed the explicit element limit.',
          );
        const raw = e.getAttributeNS(XMI, 'id'),
          xmlId = raw === null ? null : xmlSpace(raw);
        if (!xmlId || !isNativeXmlId(xmlId))
          return fail(
            e,
            'unsupported-capability',
            'anonymous-profile-instance-unavailable',
            'Profile classifier instances require an explicit valid XML identity.',
          );
        if (xmlIds.get(resource.uri)!.has(xmlId))
          return fail(e, 'malformed-transport', 'duplicate-xmi-id', 'An XML identity is defined twice.');
        xmlIds.get(resource.uri)!.add(xmlId);
        if (preservation && !maps.get(resource.uri)!.has(xmlId))
          return fail(
            e,
            'malformed-transport',
            'preservation-id-map',
            'A profile instance has no preservation identity.',
          );
        const identity = { resource: resource.uri, ref: maps.get(resource.uri)?.get(xmlId) ?? xmlId };
        nodeOrigins.set(key(identity), origin(e));
        identities?.definition(resource, e, identity);
        profileObjects.push({
          identity,
          element: e,
          source: origin(e),
          sourceAt: origin,
          reference: ref,
          ...(identities ? { identities: true as const } : {}),
        });
        return;
      }
      readNode(e, e.localName ?? e.tagName);
    };
    if (root.namespaceURI === XMI && root.localName === 'XMI') {
      if (
        Array.from(root.childNodes).some(
          (n) => (n.nodeType === 3 || n.nodeType === 4) && n.nodeValue && xmlSpace(n.nodeValue),
        )
      )
        fail(
          root,
          'malformed-transport',
          'unexpected-model-text',
          'The XMI wrapper cannot contain unmapped character data.',
        );
      for (const a of Array.from(root.attributes))
        if (a.namespaceURI !== XMLNS && !(a.namespaceURI === XML && a.localName === 'base'))
          fail(
            root,
            'unsupported-capability',
            'unsupported-xmi-root-attribute',
            'The selected profile does not implement root attribute ' + a.name + '.',
          );
      for (const child of childElements(root))
        if (child.namespaceURI === XMI && child.localName === 'Extension') extension(child);
        else rootObject(child);
    } else rootObject(root);
  }
  const basicModel = () =>
    parseUmlModelJson({
      format: 'inkstick.uml-model',
      version: 1,
      umlVersion: info.umlVersion,
      resources: bundle.resources.map((r) => ({
        uri: r.uri,
        elements: records
          .get(r.uri)!
          .map((n) => ({ id: n.id, metaclass: n.metaclass, properties: Object.fromEntries(n.properties) })),
      })),
    });
  const diagnostics: SemanticDiagnostic[] = [...(bundle.diagnostics ?? [])];
  for (const proxy of proxyTypes) {
    const target = nodes.get(key(proxy.target));
    if (target && !catalog.isSubtypeOf(target.metaclass, proxy.expected))
      xmiError(
        'invalid-model',
        'xmi-proxy-type',
        'The resolved target does not conform to its proxy type annotation.',
        '',
        proxy.source,
        proxy.target.ref,
        proxy.target.resource,
      );
  }
  if (preservation) {
    for (const resource of preservation.resources) {
      const list = records.get(resource.uri)!,
        ids = new Set(list.map((n) => n.id));
      if (
        ids.size + profileObjects.filter((o) => o.identity.resource === resource.uri).length !==
          resource.identities.length ||
        resource.elementOrder.length !== ids.size ||
        new Set(resource.elementOrder).size !== ids.size ||
        resource.elementOrder.some((id) => !ids.has(id))
      )
        xmiError(
          'malformed-transport',
          'preservation-record-order',
          'Preservation record order/identities do not match actual XML definitions.',
        );
      records.set(
        resource.uri,
        resource.elementOrder.map((id) => nodes.get(key({ resource: resource.uri, ref: id }))!),
      );
    }
    const seen = new Set<string>();
    for (const item of preservation.properties) {
      const node = nodes.get(key(item.owner));
      if (!node)
        xmiError(
          'malformed-transport',
          'preservation-owner',
          'A preserved property has no model definition.',
        );
      const itemKey = JSON.stringify([item.owner.resource, item.owner.ref, item.name]);
      if (seen.has(itemKey))
        xmiError('malformed-transport', 'duplicate-preserved-property', 'A native field is preserved twice.');
      seen.add(itemKey);
      let p: MetamodelProperty;
      try {
        p = catalog.property(node.metaclass, item.name);
      } catch (error) {
        dataError(
          error,
          'unknown-preserved-property',
          'Preservation cannot implement unknown native fields.',
        );
      }
      const present = node.properties.has(item.name),
        values = item.values;
      let valid = !present;
      switch (item.reason) {
        case 'empty':
          valid = valid && values.length === 0;
          break;
        case 'derived':
          valid = valid && p!.derived;
          break;
        case 'default':
          valid = valid && isNativeDefault(p!, values, catalog);
          break;
        case 'opposite': {
          const edge = nesting.find((n) => key(n.child) === key(item.owner));
          valid =
            valid &&
            !!edge &&
            p!.opposites.includes(edge.property.definition.id) &&
            values.length === 1 &&
            key(reference(values[0]!, item.owner.resource)) === key(edge.parent);
          break;
        }
        case 'real-approximation': {
          const actual = node.properties.get(item.name) ?? [];
          valid =
            present &&
            nativeXmiValueKind(p!, catalog) === 'Real' &&
            actual.length === values.length &&
            values.every(
              (v, i) =>
                realAtom(v) &&
                realAtom(actual[i]!) &&
                binary64Real(v.real) !== undefined &&
                nativeRealValueKey(binary64Real(v.real)!) ===
                  nativeRealValueKey((actual[i] as { real: string }).real),
            );
          if (
            valid &&
            !diagnostics.some(
              (d) =>
                d.code === 'real-binary64-approximation' &&
                d.elementId === item.owner.ref &&
                d.resourceUri === item.owner.resource,
            )
          )
            diagnostics.push(
              warning(
                'real-binary64-approximation',
                'Restored an original exact Real from explicitly approximate standard XML.',
              ),
            );
          break;
        }
      }
      if (!valid)
        xmiError(
          'malformed-transport',
          'preservation-property-reason',
          'A preservation field conflicts with XML or its declared suppression reason.',
        );
      node.properties.set(item.name, [...values]);
    }
    for (const item of preservation.explicitLocalReferences) {
      const node = nodes.get(key(item.owner)),
        values = node?.properties.get(item.name),
        value = values?.[item.index];
      if (
        !value ||
        typeof value !== 'object' ||
        !('ref' in value) ||
        (value.resource !== undefined && value.resource !== item.owner.resource)
      )
        xmiError(
          'malformed-transport',
          'preservation-reference-spelling',
          'An explicit local-reference marker has no matching native reference.',
        );
      values![item.index] = { ref: value.ref, resource: item.owner.resource };
    }
  }
  let model: UmlModelDocument | undefined,
    profileAdmission: ProfileAdmission | undefined =
      work || complete ? { work, completeApplications: complete } : undefined;
  try {
    model = basicModel();
    if (
      profileObjects.length ||
      preservation?.profileCarrier ||
      model.resources.some((r) => r.elements.some((e) => e.metaclass === 'ProfileApplication')) ||
      (complete && expanded)
    ) {
      const profiled = importProfileXmi(model, profileObjects, preservation, {
        expandedProfiles: expanded,
        work,
        completeApplications: complete,
      });
      model = profiled.model;
      if (profiled.analysis)
        profileAdmission = { work, profiles: profiled.analysis, completeApplications: complete };
      profileOrigins.push(...profiled.origins);
      for (const diagnostic of profiled.diagnostics)
        if (
          !diagnostics.some(
            (d) =>
              d.code === diagnostic.code &&
              d.elementId === diagnostic.elementId &&
              d.resourceUri === diagnostic.resourceUri,
          )
        )
          diagnostics.push(diagnostic);
    }
    admitted(model, info, profileAdmission);
  } catch (error) {
    if (error instanceof SemanticDataError) {
      const sourceFor = (d: SemanticDiagnostic) => {
        if (d.source) return d.source;
        if (d.path.startsWith('/profileData')) {
          const at = /^\/profileData\/instances\/(\d+)/.exec(d.path),
            instance = at ? model?.profileData?.instances[Number(at[1])] : undefined;
          return (
            profileOrigins.find((o) => o.path === d.path)?.source ??
            (instance
              ? nodeOrigins.get(key({ resource: instance.resource, ref: instance.id }))
              : undefined) ??
            profileObjects.find(
              (o) => o.identity.ref === d.elementId && o.identity.resource === d.resourceUri,
            )?.source ??
            (d.elementId && d.resourceUri
              ? nodeOrigins.get(key({ resource: d.resourceUri, ref: d.elementId }))
              : undefined)
          );
        }
        const match = /^\/resources\/(\d+)\/elements\/(\d+)(?:\/properties\/([^/]+)(?:\/(\d+))?)?/.exec(
          d.path,
        );
        const resource = match ? model?.resources[Number(match[1])] : undefined,
          element = match ? resource?.elements[Number(match[2])] : undefined;
        const field = match?.[3]?.replaceAll('~1', '/').replaceAll('~0', '~'),
          index = match?.[4] === undefined ? undefined : Number(match[4]);
        return (
          uses.find(
            (u) =>
              u.node.id === (element?.id ?? d.elementId) &&
              u.node.identity.resource === (resource?.uri ?? d.resourceUri) &&
              (field === undefined || u.property === field) &&
              (index === undefined || u.index === index),
          )?.source ??
          (element && resource
            ? nodeOrigins.get(key({ resource: resource.uri, ref: element.id }))
            : undefined)
        );
      };
      throw new SemanticDataError(error.diagnostics.map((d) => ({ ...d, source: sourceFor(d) ?? d.source })));
    }
    throw error;
  }
  const modelSha = nativeXmiModelHash(model!),
    origins: NativeXmiOrigin[] = [...profileOrigins];
  const usesByNode = new Map<string, typeof uses>();
  for (const use of uses) {
    const id = key(use.node.identity),
      list = usesByNode.get(id) ?? [];
    list.push(use);
    usesByNode.set(id, list);
  }
  for (const [ri, r] of model!.resources.entries())
    for (const [ei, e] of r.elements.entries()) {
      const source = nodeOrigins.get(key({ resource: r.uri, ref: e.id }));
      if (source)
        origins.push({
          resourceUri: r.uri,
          elementId: e.id,
          path: '/resources/' + ri + '/elements/' + ei,
          source,
        });
      for (const use of usesByNode.get(key({ resource: r.uri, ref: e.id })) ?? [])
        origins.push({
          resourceUri: r.uri,
          elementId: e.id,
          path:
            '/resources/' + ri + '/elements/' + ei + '/properties/' + pointer(use.property) + '/' + use.index,
          source: use.source,
        });
    }
  return immutableData({
    model: model!,
    profile: info.id,
    extensions: rawExtensions.map((e) => ({ ...e, modelSha256: modelSha })),
    origins,
    diagnostics,
    capabilities: nativeXmiCapabilitiesFor(info),
    ...(identities ? { identities: identities.report() } : {}),
  });
}
