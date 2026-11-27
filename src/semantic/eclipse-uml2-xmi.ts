import { XMLSerializer } from '@xmldom/xmldom';
import { z } from 'zod';
import { assertPassiveDiagramData } from './passive-data.js';
import { immutableData } from './immutable.js';
import {
  parseUmlModelJson,
  readSemanticJson,
  SemanticDataError,
  semanticResourceUriSchema,
  type UmlModelDocument,
  type SemanticDiagnostic,
  type SemanticDiagnosticCategory,
} from './resources.js';
import { exportNativeXmi, importNativeXmi } from './xmi.js';
import { isNativeXmlId } from './xmi-values.js';
import {
  native25XmiProfile,
  type NativeXmiBundle,
  type NativeXmiImport,
  type NativeXmiLimits,
  type NativeXmiResource,
  type NativeXmiOrigin,
} from './xmi-types.js';
import { parseNativeXml, xmlSource, xmiLimits, trimXmlWhitespace } from './xmi-xml.js';

// Eclipse UML2 5.6.0.v20260216-0916 exposes XMI2UMLResource.Factory.INSTANCE
// with the UML 20131001 wire namespace. Inkstick projects only the core
// fields listed below from its UML 2.5.1 model through that factory's format.
// https://download.eclipse.org/modeling/mdt/uml2/builds/release/5.6.0/
export const eclipseUml2XmiProfile = 'eclipse-uml2-5.6.0-v20260216-0916-core-xmi' as const;
const X = 'http://www.omg.org/spec/XMI/20131001',
  U = 'http://www.omg.org/spec/UML/20131001',
  ENGINE = 'http://www.eclipse.org/uml2/5.0.0/UML',
  XMLNS = 'http://www.w3.org/2000/xmlns/',
  XSI = 'http://www.w3.org/2001/XMLSchema-instance',
  XML = 'http://www.w3.org/XML/1998/namespace';
const fields: Readonly<Record<string, readonly string[]>> = immutableData({
  Model: ['name', 'packagedElement'],
  Package: ['name', 'packagedElement'],
  Class: ['name', 'ownedAttribute', 'ownedOperation', 'generalization', 'interfaceRealization'],
  Interface: ['name', 'ownedAttribute', 'ownedOperation'],
  Enumeration: ['name', 'ownedLiteral'],
  EnumerationLiteral: ['name', 'enumeration'],
  DataType: ['name'],
  Property: ['name', 'type', 'association', 'owningAssociation'],
  Operation: ['name', 'ownedParameter', 'class'],
  Parameter: ['name', 'type', 'direction'],
  Generalization: ['general', 'specific'],
  InterfaceRealization: ['name', 'contract', 'implementingClassifier', 'client', 'supplier'],
  Association: ['name', 'memberEnd', 'ownedEnd'],
});
const capabilities = immutableData({
  profile: eclipseUml2XmiProfile,
  tool: 'Eclipse UML2',
  version: '5.6.0.v20260216-0916',
  sourceNativeVersion: '2.5.1',
  wireUmlVersion: '2.5',
  wireUmlNamespace: U,
  xmiNamespace: X,
  engineNamespace: ENGINE,
  wireRoot: 'xmi:XMI',
  factory: 'XMI2UMLResource.Factory.INSTANCE',
  supportedFields: fields,
  resourceCount: 1,
  explicitXmlIdentities: true,
  sourceBoundPreservation: true,
  verifiedConsumerFixture: 'examples/semantic/eclipse-uml2-library.model.json',
  mapping:
    'Explicit selected core-fact projection;broader version semantics remain unverified.',
  appliedProfiles: false,
  uuidReconciliation: false,
  anonymousDefinitions: false,
  passiveVendorExtensions: false,
  unsupportedFacts: 'rejected',
  fullModelValidation: false,
  fullInterchangeConformance: false,
  legacyExactNative251Cell: 'unverified-tool-format-limited',
  modelioCell: 'unverified',
});
export function getEclipseUml2XmiCapabilities() {
  return capabilities;
}
export interface EclipseUml2XmiOptions {
  readonly profile?: typeof eclipseUml2XmiProfile;
  readonly limits?: Partial<NativeXmiLimits>;
  readonly sourceName?: string;
  readonly lossMode?: 'strict' | 'allow';
}
export interface EclipseUml2TransportAnnotation {
  readonly resourceUri: string;
  readonly namespace: string;
  readonly name: string;
  readonly value: string;
  readonly decision: 'record-and-normalize';
}
export interface EclipseUml2AdapterReport {
  readonly format: 'inkstick.eclipse-uml2-adapter-report';
  readonly version: 1;
  readonly adapter: typeof eclipseUml2XmiProfile;
  readonly direction: 'export' | 'import';
  readonly sourceUmlVersion: '2.5' | '2.5.1';
  readonly targetUmlVersion: '2.5' | '2.5.1';
  readonly wireUmlNamespace: string;
  readonly engineNamespace: string;
  readonly decision: 'explicit-bounded-core-projection';
  readonly removedTransportAnnotations: readonly EclipseUml2TransportAnnotation[];
  readonly sourceBoundPreservation: boolean;
  readonly loss: {
    readonly requestedMode: 'strict' | 'allow';
    readonly droppedModelFacts: readonly string[];
    readonly approximatedModelFacts: readonly string[];
    readonly unsupportedFacts: 'rejected';
    readonly broaderVersionSemantics: 'unverified';
  };
  readonly fullModelValidation: false;
  readonly fullInterchangeConformance: false;
}
export type EclipseUml2XmiBundle = Omit<
  NativeXmiBundle,
  'format' | 'profile' | 'capabilities'
> & {
  readonly format: 'inkstick.eclipse-uml2-xmi-bundle';
  readonly profile: typeof eclipseUml2XmiProfile;
  readonly capabilities: typeof capabilities;
  readonly report: EclipseUml2AdapterReport;
};
export type EclipseUml2XmiImport = Omit<NativeXmiImport, 'profile' | 'capabilities'> & {
  readonly profile: typeof eclipseUml2XmiProfile;
  readonly capabilities: typeof capabilities;
  readonly report: EclipseUml2AdapterReport;
};
function fail(
  code: string,
  message: string,
  path: string,
  category: SemanticDiagnosticCategory = 'unsupported-capability',
  source?: SemanticDiagnostic['source'],
  elementId?: string,
  resourceUri?: string,
): never {
  throw new SemanticDataError([
    {
      severity: 'error',
      category,
      code: 'eclipse-cell-' + code,
      message,
      path,
      hint: 'Select the exact bounded Eclipse profile and declared core fields;use the original native profiles for other facts. No unsupported fact is silently dropped.',
      ...(source ? { source } : {}),
      ...(elementId ? { elementId } : {}),
      ...(resourceUri ? { resourceUri } : {}),
    },
  ]);
}
/** Shared surface option admission;presence of unrelated options never broadens scope. */
export function assertEclipseUml2Options(
  options: unknown,
  importing = false,
): asserts options is EclipseUml2XmiOptions {
  assertPassiveDiagramData(options);
  if (!options || typeof options !== 'object' || Array.isArray(options))
    fail('options', 'Supply an options object.', '/options', 'malformed-transport');
  const allowed = importing
    ? ['limits', 'sourceName']
    : ['profile', 'limits', 'sourceName', 'lossMode'];
  for (const [key, value] of Object.entries(options))
    if (value !== undefined && !allowed.includes(key))
      fail(
        'option-scope',
        'The selected option is outside this bounded adapter.',
        '/options/' + key,
      );
  const selected = options as EclipseUml2XmiOptions;
  if (selected.profile !== undefined && selected.profile !== eclipseUml2XmiProfile)
    fail('profile', 'Select the exact named adapter.', '/options/profile');
  if (selected.lossMode !== undefined && !['strict', 'allow'].includes(selected.lossMode))
    fail(
      'loss-mode',
      'Use strict or allow;unsupported facts still refuse.',
      '/options/lossMode',
      'malformed-transport',
    );
}
function admit(
  model: UmlModelDocument,
  limits: NativeXmiLimits,
  origins: readonly NativeXmiOrigin[] = [],
) {
  if (model.umlVersion !== '2.5.1')
    fail('model-version', 'This adapter explicitly accepts native UML2.5.1.', '/umlVersion');
  if (model.profileData !== undefined)
    fail('profile-data', 'Profile data is outside the fixed core cell.', '/profileData');
  if (model.resources.length !== 1)
    fail(
      'resource-scope',
      'The fixed cell supports one supplied model resource.',
      '/resources',
    );
  if (Buffer.byteLength(JSON.stringify(model)) > limits.maxBytes)
    fail(
      'byte-limit',
      'The source exceeds the explicit byte limit.',
      '/resources',
      'malformed-transport',
    );
  const resource = model.resources[0]!;
  if (resource.elements.length > limits.maxElements)
    fail(
      'element-limit',
      'The source exceeds the explicit element limit.',
      '/resources/0/elements',
      'malformed-transport',
    );
  for (const [i, e] of resource.elements.entries()) {
    const path = '/resources/0/elements/' + i,
      at = origins.find((o) => o.resourceUri === resource.uri && o.elementId === e.id)?.source;
    if (!isNativeXmlId(e.id))
      fail(
        'identity',
        'The core cell requires an explicit XMLlegal identity.',
        path + '/id',
        'unsupported-capability',
        at,
        e.id,
        resource.uri,
      );
    if (!Object.hasOwn(fields, e.metaclass))
      fail(
        'metaclass',
        'This metaclass is outside the bounded cell.',
        path + '/metaclass',
        'unsupported-capability',
        at,
        e.id,
        resource.uri,
      );
    for (const name of Object.keys(e.properties))
      if (!fields[e.metaclass]!.includes(name))
        fail(
          'property',
          'This field is outside the bounded cell.',
          path + '/properties/' + name,
          'unsupported-capability',
          at,
          e.id,
          resource.uri,
        );
  }
}
function report(
  direction: 'export' | 'import',
  preservation: boolean,
  annotations: readonly EclipseUml2TransportAnnotation[],
  lossMode: 'strict' | 'allow' = 'strict',
): EclipseUml2AdapterReport {
  return immutableData({
    format: 'inkstick.eclipse-uml2-adapter-report',
    version: 1,
    adapter: eclipseUml2XmiProfile,
    direction,
    sourceUmlVersion: direction === 'export' ? '2.5.1' : '2.5',
    targetUmlVersion: direction === 'export' ? '2.5' : '2.5.1',
    wireUmlNamespace: U,
    engineNamespace: ENGINE,
    decision: 'explicit-bounded-core-projection',
    removedTransportAnnotations: annotations,
    sourceBoundPreservation: preservation,
    loss: {
      requestedMode: lossMode,
      droppedModelFacts: [],
      approximatedModelFacts: [],
      unsupportedFacts: 'rejected',
      broaderVersionSemantics: 'unverified',
    },
    fullModelValidation: false,
    fullInterchangeConformance: false,
  });
}
export function exportEclipseUml2Xmi(
  input: unknown,
  options: EclipseUml2XmiOptions = {},
): EclipseUml2XmiBundle {
  assertEclipseUml2Options(options);
  const value = readSemanticJson(input, { sourceName: options.sourceName });
  assertPassiveDiagramData(value);
  const model = parseUmlModelJson(value, { sourceName: options.sourceName }),
    limits = xmiLimits(options.limits);
  admit(model, limits);
  const encoded = exportNativeXmi(
    { ...model, umlVersion: '2.5' },
    { profile: native25XmiProfile, limits, lossMode: 'strict' },
  );
  return immutableData({
    ...encoded,
    format: 'inkstick.eclipse-uml2-xmi-bundle',
    profile: eclipseUml2XmiProfile,
    capabilities,
    report: report('export', encoded.preservation !== undefined, [], options.lossMode),
  });
}
const bundleSchema = z.strictObject({
  format: z.literal('inkstick.eclipse-uml2-xmi-bundle').optional(),
  version: z.literal(1).optional(),
  profile: z.literal(eclipseUml2XmiProfile),
  resources: z
    .array(
      z.strictObject({
        uri: semanticResourceUriSchema,
        documentUri: semanticResourceUriSchema,
        xml: z.string(),
        sourceName: z.string().optional(),
      }),
    )
    .min(1)
    .max(1),
  preservation: z.unknown().optional(),
  diagnostics: z.array(z.unknown()).optional(),
  capabilities: z.unknown().optional(),
  report: z.unknown().optional(),
});
function identityPreservation(input: unknown) {
  if (input === undefined) return;
  if (!input || typeof input !== 'object' || Array.isArray(input))
    fail(
      'preservation-shape',
      'Supply native source-bound preservation data.',
      '/preservation',
      'malformed-transport',
    );
  const resources = (input as { resources?: unknown }).resources;
  if (Array.isArray(resources))
    for (const r of resources)
      if (r && typeof r === 'object' && Array.isArray(r.identities))
        for (const id of r.identities)
          if (
            id &&
            typeof id === 'object' &&
            typeof id.id === 'string' &&
            typeof id.xmlId === 'string' &&
            id.id !== id.xmlId
          )
            fail(
              'identity-map',
              'Aliased source identities are outside this bounded cell.',
              '/preservation/resources',
            );
}
export function importEclipseUml2Xmi(
  input: unknown,
  options: Pick<EclipseUml2XmiOptions, 'limits' | 'sourceName'> = {},
): EclipseUml2XmiImport {
  assertEclipseUml2Options(options, true);
  const value = readSemanticJson(input, { sourceName: options.sourceName });
  assertPassiveDiagramData(value);
  const parsed = bundleSchema.safeParse(value);
  if (!parsed.success)
    fail(
      'bundle-shape',
      parsed.error.issues.map((e) => e.message).join('; '),
      '',
      'malformed-transport',
    );
  const bundle = parsed.data,
    limits = xmiLimits(options.limits);
  identityPreservation(bundle.preservation);
  const annotations: EclipseUml2TransportAnnotation[] = [],
    locations = new Map<string, { name: string; xml: string; offsets: Map<number, number> }>();
  const resources: NativeXmiResource[] = bundle.resources.map((resource) => {
    const name = resource.sourceName ?? resource.documentUri,
      original = resource.xml,
      { document, spans } = parseNativeXml(original, name, limits),
      root = document.documentElement;
    if (!root || root.namespaceURI !== X || root.localName !== 'XMI')
      fail(
        'wrapper',
        'Use the exact tool XMIwrapper.',
        '/resources',
        'unsupported-capability',
        xmlSource(original, name, 0),
      );
    let changed = false;
    for (const a of Array.from(root.attributes)) {
      if (a.namespaceURI === XMLNS || (a.namespaceURI === XML && a.localName === 'base'))
        continue;
      if (a.namespaceURI === X && a.localName === 'version') {
        if (a.value !== '20131001')
          fail(
            'transport-version',
            'Unknown tool XMIversion.',
            '/resources',
            'unsupported-capability',
            xmlSource(original, name, spans.get(root)!.start),
          );
      } else if (a.namespaceURI === XSI && a.localName === 'schemaLocation') {
        const values = trimXmlWhitespace(a.value).split(/[ \t\r\n]+/);
        if (values.length !== 2 || values[0] !== U || values[1] !== ENGINE)
          fail(
            'schema-location',
            'Only the exact passive tool schema hint is supported.',
            '/resources',
            'unsupported-capability',
            xmlSource(original, name, spans.get(root)!.start),
          );
      } else
        fail(
          'transport-metadata',
          'Unrecognized roottransport annotation.',
          '/resources',
          'unsupported-capability',
          xmlSource(original, name, spans.get(root)!.start),
        );
      annotations.push({
        resourceUri: resource.uri,
        namespace: a.namespaceURI!,
        name: a.localName!,
        value: a.value,
        decision: 'record-and-normalize',
      });
      root.removeAttributeNode(a);
      changed = true;
    }
    if (changed && bundle.preservation !== undefined)
      fail(
        'preservation-transport',
        'Use primary-only tool XMLor unchanged source-bound adapter XML;do not rebind preservation anchors.',
        '/preservation',
      );
    // The allowlisted tool metadata can change serialization offsets.
    // Reassociate element spans before returning origins in the caller's XML.
    const normalized = changed ? new XMLSerializer().serializeToString(document) : original,
      offsets = new Map<number, number>();
    if (changed) {
      const normalizedSpans = parseNativeXml(normalized, name, limits).spans,
        before = [...spans.values()],
        after = [...normalizedSpans.values()];
      if (before.length !== after.length)
        fail(
          'normalization',
          'Transport normalization changed the element graph.',
          '/resources',
          'malformed-transport',
        );
      for (let i = 0; i < before.length; i++) offsets.set(after[i]!.start, before[i]!.start);
    }
    locations.set(resource.uri, { name, xml: original, offsets });
    return { ...resource, xml: normalized };
  });
  const originalSource = <T extends SemanticDiagnostic['source']>(
    source: T,
    uri?: string,
  ): T => {
    if (!source || source.offset === undefined) return source;
    const context = uri
      ? locations.get(uri)
      : [...locations.values()].find((c) => c.name === source.name);
    const at = context?.offsets.get(source.offset);
    return context && at !== undefined
      ? ({ ...source, ...xmlSource(context.xml, context.name, at) } as T)
      : source;
  };
  let decoded: NativeXmiImport;
  try {
    decoded = importNativeXmi(
      {
        profile: native25XmiProfile,
        resources,
        ...(bundle.preservation === undefined ? {} : { preservation: bundle.preservation }),
      },
      { limits },
    );
  } catch (error) {
    if (error instanceof SemanticDataError)
      throw new SemanticDataError(
        error.diagnostics.map((d) => ({
          ...d,
          source: originalSource(d.source, d.resourceUri),
        })),
      );
    throw error;
  }
  if (decoded.extensions.length)
    fail(
      'extension',
      'Passive vendor extensions are outside this bounded cell.',
      '/extensions',
    );
  const origins = decoded.origins.map((o) => ({
      ...o,
      source: originalSource(o.source, o.resourceUri)!,
    })),
    model = parseUmlModelJson({ ...decoded.model, umlVersion: '2.5.1' });
  admit(model, limits, origins);
  return immutableData({
    ...decoded,
    model,
    origins,
    profile: eclipseUml2XmiProfile,
    capabilities,
    report: report('import', bundle.preservation !== undefined, annotations),
  });
}
