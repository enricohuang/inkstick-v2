import { z } from 'zod';
import { getUmlDiagramInterchangeCatalog, uml251DiagramCatalogProfile } from './diagram-catalog.js';
import type { MetamodelSourceIdentity, MetamodelSourceReference } from './metamodel-source-graph.js';
import {
  parseUmlModelJson,
  readSemanticJson,
  semanticAtomSchema,
  semanticResourceUriSchema,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelAtom,
  type UmlModelDocument,
} from './resources.js';
import { immutableData } from './immutable.js';
import { assertPassiveDiagramData } from './passive-data.js';
export { assertPassiveDiagramData } from './passive-data.js';

export interface UmlDiagramDataValue {
  readonly datatype: MetamodelSourceIdentity;
  readonly properties: Readonly<Record<string, readonly UmlDiagramAtom[]>>;
}
export type UmlDiagramAtom = UmlModelAtom | UmlDiagramDataValue;
export interface UmlDiagramElement {
  readonly id: string;
  readonly metaclass: MetamodelSourceIdentity;
  readonly properties: Readonly<Record<string, readonly UmlDiagramAtom[]>>;
}
export interface UmlDiagramResource {
  readonly uri: string;
  readonly elements: readonly UmlDiagramElement[];
}
// UML 2.5.1 Annex B.3 joins diagram elements to semantic UML elements
// through modelElement. The carrier gives both stores one identity space.
export interface UmlDiagramDocument {
  readonly format: 'inkstick.uml-diagrams';
  readonly version: 1;
  readonly profile: typeof uml251DiagramCatalogProfile;
  readonly model: UmlModelDocument;
  readonly resources: readonly UmlDiagramResource[];
}
export const diagramPointer = (v: string | number) => String(v).replaceAll('~', '~0').replaceAll('/', '~1');
const issue = (
  code: string,
  message: string,
  path: string,
  category: SemanticDiagnostic['category'] = 'malformed-transport',
): SemanticDiagnostic => ({
  severity: 'error',
  category,
  code,
  message,
  path,
  hint: 'Use explicit native diagram/profile identities and passive canonical JSON;helpers resolve unambiguous metamodel field names.',
});
const identity = z.strictObject({ source: semanticResourceUriSchema, ref: z.string().min(1) });
const atom: z.ZodType<UmlDiagramAtom> = z.lazy(() =>
  z.union([semanticAtomSchema, z.strictObject({ datatype: identity, properties: properties })]),
);
const properties: z.ZodType<Record<string, UmlDiagramAtom[]>> = z.unknown().transform((value, ctx) => {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    ctx.addIssue({ code: 'custom', message: 'Use an object mapping qualified property URIs to arrays.' });
    return {};
  }
  const entries: [string, UmlDiagramAtom[]][] = [];
  for (const [k, v] of Object.entries(value)) {
    const result = z.array(atom).safeParse(v);
    if (result.success) entries.push([k, result.data]);
    else
      for (const e of result.error.issues)
        ctx.addIssue({ code: 'custom', path: [k, ...e.path], message: e.message });
  }
  return Object.fromEntries(entries);
});
const element = z.strictObject({ id: z.string().min(1), metaclass: identity, properties });
const schema = z.strictObject({
  format: z.literal('inkstick.uml-diagrams'),
  version: z.literal(1),
  profile: z.literal(uml251DiagramCatalogProfile),
  model: z.unknown(),
  resources: z.array(z.strictObject({ uri: semanticResourceUriSchema, elements: z.array(element) })),
});
export function parseUmlDiagramJson(
  input: unknown,
  options: { readonly sourceName?: string } = {},
): UmlDiagramDocument {
  const value = readSemanticJson(input, options);
  assertPassiveDiagramData(value);
  if (
    value &&
    typeof value === 'object' &&
    'profile' in value &&
    value.profile !== uml251DiagramCatalogProfile
  )
    throw new SemanticDataError([
      issue(
        'diagram-profile-unavailable',
        'Select the exact supported UMLDI251/DD1.1profile.',
        '/profile',
        'unsupported-capability',
      ),
    ]);
  const parsed = schema.safeParse(value);
  if (!parsed.success)
    throw new SemanticDataError(
      parsed.error.issues.map((e) =>
        issue(
          'diagram-json-shape',
          e.message,
          '/' + e.path.map((p) => diagramPointer(p as string | number)).join('/'),
        ),
      ),
    );
  let model: UmlModelDocument;
  try {
    model = parseUmlModelJson(parsed.data.model, options);
  } catch (e) {
    if (!(e instanceof SemanticDataError)) throw e;
    throw new SemanticDataError(e.diagnostics.map((d) => ({ ...d, path: '/model' + d.path })));
  }
  if (model.umlVersion !== '2.5.1')
    throw new SemanticDataError([
      issue(
        'diagram-model-version-unavailable',
        'This profile binds native UML2.5.1;other model versions need their own diagram profile.',
        '/model/umlVersion',
        'unsupported-capability',
      ),
    ]);
  const uris = new Set<string>(),
    ids = new Set(model.resources.flatMap((r) => r.elements.map((e) => JSON.stringify([r.uri, e.id]))));
  for (const [ri, r] of parsed.data.resources.entries()) {
    if (uris.has(r.uri))
      throw new SemanticDataError([
        issue('duplicate-diagram-resource', 'Repeated diagram resource URI.', '/resources/' + ri + '/uri'),
      ]);
    uris.add(r.uri);
    for (const [ei, e] of r.elements.entries()) {
      const id = JSON.stringify([r.uri, e.id]);
      if (ids.has(id))
        throw new SemanticDataError([
          issue(
            'duplicate-diagram-identity',
            'Combined model/diagram IDs must be unique within their resource.',
            '/resources/' + ri + '/elements/' + ei + '/id',
          ),
        ]);
      ids.add(id);
    }
  }
  return immutableData({ ...parsed.data, model });
}
export function serializeUmlDiagramJson(input: UmlDiagramDocument): string {
  return JSON.stringify(parseUmlDiagramJson(input), null, 2) + '\n';
}
export function diagramPropertyKey(id: MetamodelSourceIdentity): string {
  return id.source + '#' + encodeURIComponent(id.ref);
}
// Preserve the declaring property URI for inherited and redefined roles.
function lowered(
  type: MetamodelSourceIdentity,
  input: Readonly<Record<string, readonly UmlDiagramAtom[]>>,
): Readonly<Record<string, readonly UmlDiagramAtom[]>> {
  assertPassiveDiagramData(input);
  const catalog = getUmlDiagramInterchangeCatalog(),
    result: [string, readonly UmlDiagramAtom[]][] = [];
  for (const [name, values] of Object.entries(input)) {
    let property;
    if (name.includes('#')) property = catalog.propertyById(name);
    else {
      const candidates = [...catalog.properties(type), ...catalog.associationEnds(type)].filter(
          (p) => p.name === name,
        ),
        unique = [...new Map(candidates.map((p) => [diagramPropertyKey(p.identity), p])).values()];
      if (unique.length !== 1)
        throw new SemanticDataError([
          issue(
            'diagram-property-name-ambiguous',
            'Select an exact property URI for ' + name + '.',
            '/properties/' + diagramPointer(name),
            'unsupported-capability',
          ),
        ]);
      property = unique[0]!;
    }
    const key = diagramPropertyKey(property.identity);
    if (result.some(([k]) => k === key))
      throw new SemanticDataError([
        issue(
          'duplicate-diagram-property',
          'Two spellings select the same native field.',
          '/properties/' + diagramPointer(name),
        ),
      ]);
    result.push([key, structuredClone(values)]);
  }
  return immutableData(Object.fromEntries(result));
}
export function diagramElementRecord(
  id: string,
  metaclass: MetamodelSourceReference,
  properties: Readonly<Record<string, readonly UmlDiagramAtom[]>> = {},
): UmlDiagramElement {
  const c = getUmlDiagramInterchangeCatalog(),
    type = c.metaclass(metaclass).identity;
  return immutableData({ id, metaclass: type, properties: lowered(type, properties) });
}
export function diagramDataValue(
  datatype: MetamodelSourceReference,
  properties: Readonly<Record<string, readonly UmlDiagramAtom[]>> = {},
): UmlDiagramDataValue {
  const c = getUmlDiagramInterchangeCatalog(),
    type = c.definition(datatype, 'http://www.omg.org/spec/DD/20131001/DC.xmi').identity;
  return immutableData({ datatype: type, properties: lowered(type, properties) });
}

export function parseUmlDiagramAtom(input: unknown): UmlDiagramAtom {
  assertPassiveDiagramData(input);
  const parsed = atom.safeParse(input);
  if (!parsed.success)
    throw new SemanticDataError(
      parsed.error.issues.map((e) =>
        issue(
          'diagram-atom-shape',
          e.message,
          '/' + e.path.map((p) => diagramPointer(p as string | number)).join('/'),
        ),
      ),
    );
  return immutableData(parsed.data);
}
