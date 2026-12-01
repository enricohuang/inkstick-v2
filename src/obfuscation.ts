import { parseDiagram } from './compile.js';
import { isDocumentSetInput, parseDocumentSet } from './document-sets.js';
import type { Diagram, DocumentSet, StyleRule } from './model.js';
import type { PreprocessOptions } from './preprocess/types.js';
import { diagramJsonSchema } from './schema-discovery.js';

interface SchemaNode {
  $ref?: string;
  $defs?: Record<string, SchemaNode>;
  oneOf?: SchemaNode[];
  anyOf?: SchemaNode[];
  type?: string;
  const?: unknown;
  enum?: unknown[];
  pattern?: string;
  maxLength?: number;
  minItems?: number;
  maxItems?: number;
  required?: string[];
  properties?: Record<string, SchemaNode>;
  additionalProperties?: boolean | SchemaNode;
  items?: SchemaNode;
  prefixItems?: SchemaNode[];
}

interface PathContext {
  field?: string;
  definition?: string;
  binary?: boolean;
  owner?: Record<string, unknown>;
}

const referencePrefix = '#/$defs/';
const resources = new Set(['sprites', 'images', 'fonts', 'fontAliases', 'subdiagrams', 'textWidths']);
const machineValues = new Set([
  'kind', 'excludeKinds', 'sourceMultiplicity', 'targetMultiplicity', 'multiplicity', 'timeZone',
  'locale', 'currency', 'format', 'pattern', 'unit', 'sequence',
]);
const memberFields = new Set(['attributes', 'operations', 'body', 'member', 'display']);
const binaryFields = new Set(['states', 'initial', 'state', 'stateLabels']);
const endpointPattern = '^[A-Za-z_][A-Za-z0-9_-]*(\\.[A-Za-z_][A-Za-z0-9_-]*)?$';
const schemaCache = new Map<'diagram' | 'document-set', SchemaNode>();
const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function schemaFor(kind: 'diagram' | 'document-set'): SchemaNode {
  const cached = schemaCache.get(kind);
  if (cached) return cached;
  const schema = diagramJsonSchema(kind) as SchemaNode;
  schemaCache.set(kind, schema);
  return schema;
}

function visitStrings(input: unknown, use: (value: string) => void): void {
  if (typeof input === 'string') use(input);
  else if (Array.isArray(input)) input.forEach(value => visitStrings(value, use));
  else if (record(input)) for (const [key, value] of Object.entries(input)) {
    use(key);
    visitStrings(value, use);
  }
}

/** Use canonical schema discriminants to distinguish a source label from an
 * enum token. JSON Schema Draft 2020-12 §§8.2.3.1 and 10.2.1 define local
 * references and union branches. The real validator checks both models.
 * https://json-schema.org/draft/2020-12/json-schema-core */
class Aliases {
  readonly #mapping = new Map<string, string>();
  readonly #occupied = new Set<string>();
  #next = 0;

  constructor(readonly root: SchemaNode, original: unknown) {
    visitStrings(original, value => this.#occupied.add(value));
  }

  name(value: string): string {
    if (!value) return value;
    const prior = this.#mapping.get(value);
    if (prior) return prior;
    let candidate: string;
    do candidate = 'Anon' + ++this.#next;
    while (this.#occupied.has(candidate));
    this.#mapping.set(value, candidate);
    return candidate;
  }

  resolve(schema: SchemaNode): SchemaNode {
    if (!schema.$ref) return schema;
    if (schema.$ref === '#') return this.root;
    const found = this.root.$defs?.[schema.$ref.slice(referencePrefix.length)];
    if (!found || !schema.$ref.startsWith(referencePrefix))
      throw new Error('Obfuscation encountered an unknown canonical schema reference.');
    return found;
  }

  matches(value: unknown, input: SchemaNode): boolean {
    const schema = this.resolve(input);
    if ('const' in schema && value !== schema.const || schema.enum && !schema.enum.includes(value)) return false;
    const alternatives = schema.oneOf ?? schema.anyOf;
    if (alternatives) return alternatives.some(alternative => this.matches(value, alternative));
    switch (schema.type) {
      case 'null': return value === null;
      case 'string': return typeof value === 'string' && (!schema.pattern || new RegExp(schema.pattern, 'u').test(value));
      case 'number': return typeof value === 'number';
      case 'integer': return Number.isInteger(value);
      case 'boolean': return typeof value === 'boolean';
      case 'array': return Array.isArray(value) && value.length >= (schema.minItems ?? 0) &&
        value.length <= (schema.maxItems ?? Infinity) && value.every((item, index) => {
          const member = schema.prefixItems?.[index] ?? schema.items;
          return !member || this.matches(item, member);
        });
      case 'object': {
        if (!record(value) || (schema.required ?? []).some(key => !Object.hasOwn(value, key))) return false;
        // A rule's discriminant is inside its selector object. Choosing
        // a branch by top-level shape would turn enum fields into aliases.
        return Object.entries(value).every(([key, item]) => {
          const property = schema.properties?.[key];
          if (property) return resources.has(key) || item === undefined || this.matches(item, property);
          if (schema.additionalProperties === false) return false;
          return typeof schema.additionalProperties !== 'object' || this.matches(item, schema.additionalProperties);
        });
      }
      default: return true;
    }
  }

  string(value: string, schema: SchemaNode, { field = '', definition, owner, binary }: PathContext): string {
    if (!value || schema.enum || 'const' in schema) return value;
    if (definition === 'FontName') {
      if (value === 'mono' || value === 'diagram') return value;
      return field === 'monospacedFont' ? 'mono' : 'diagram';
    }
    if (machineValues.has(field) || (schema.maxLength !== undefined && schema.maxLength <= 3)) return value;
    if (definition === 'JsonData' && owner?.type === 'number' && field === 'value') return value;
    if (binary && binaryFields.has(field) && (value === 'low' || value === 'high')) return value;
    if (schema.pattern === endpointPattern) return value.split('.').map(part => this.name(part)).join('.');
    if (schema.pattern?.startsWith('^#')) return value;
    if (field === 'href') return 'https://example.invalid/' + this.name(value);
    if (field === 'baseUrl') return 'https://example.invalid/';
    if (memberFields.has(field)) {
      const visibility = value.match(/^\s*[+\-#~*]\s*/)?.[0] ?? '';
      const operation = value.includes('(') && value.includes(')') ? '()' : '';
      return visibility + this.name(value) + operation;
    }
    return this.name(value);
  }

  project(value: unknown, input: SchemaNode, context: PathContext = {}): unknown {
    if (input.$ref) context = { ...context, definition: input.$ref.slice(referencePrefix.length) };
    const schema = this.resolve(input);
    const alternatives = schema.oneOf ?? schema.anyOf;
    if (alternatives) {
      const selected = alternatives.find(alternative => this.matches(value, alternative));
      if (!selected) throw new Error('Obfuscation could not select a canonical schema branch.');
      return this.project(value, selected, context);
    }
    if (typeof value === 'string') return this.string(value, schema, context);
    if (Array.isArray(value)) return value.map((item, index) =>
      this.project(item, schema.prefixItems?.[index] ?? schema.items ?? {}, context));
    if (!record(value)) return value;
    const binary = context.definition === 'TimingTrack' && Object.hasOwn(value, 'mode')
      ? value.mode === 'binary' || value.mode === 'clock' : context.binary;
    const fields: [string, unknown][] = [];
    for (const [key, item] of Object.entries(value)) {
      const property = schema.properties?.[key];
      if (property && resources.has(key)) continue;
      const dynamic = !property && typeof schema.additionalProperties === 'object' ? schema.additionalProperties : undefined;
      const literal = binary && context.field === 'stateLabels' && (key === 'low' || key === 'high');
      fields.push([dynamic && !literal ? this.name(key) : key, this.project(item, property ?? dynamic ?? {},
        { ...context, binary, owner: value, field: dynamic ? context.field : key })]);
    }
    return Object.fromEntries(fields);
  }
}

function stereotypeNames(value: unknown, names: Set<string>): void {
  if (Array.isArray(value)) {
    value.forEach(item => stereotypeNames(item, names));
  } else if (record(value)) {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'stereotype' && typeof item === 'string') names.add(item);
      else if (key === 'stereotypes' && Array.isArray(item)) {
        for (const label of item) {
          if (typeof label === 'string') names.add(label);
          else if (record(label) && typeof label.name === 'string') names.add(label.name);
        }
      } else if (key !== 'styleRules') stereotypeNames(item, names);
    }
  }
}

/** Case-folded source rules can match several distinct authored names.
 * Their aliases are all distinct, so project each old match explicitly. */
function preserveStereotypeMatches(original: Diagram, projected: Diagram, aliases: Aliases): void {
  if (!original.styleRules?.length || !projected.styleRules) return;
  const names = new Set<string>();
  stereotypeNames(original, names);
  const projectedRules = projected.styleRules;
  projected.styleRules = original.styleRules.flatMap((rule, index): StyleRule[] => {
    const resolved = projectedRules[index]!;
    const selector = rule.selector;
    if (!('stereotype' in selector) || !('stereotypeCase' in selector) ||
        selector.stereotype === undefined || selector.stereotypeCase !== 'insensitive') return [resolved];
    const stereotype = selector.stereotype;
    const matched = [...names].filter(name => name.toLowerCase() === stereotype.toLowerCase());
    return matched.length ? matched.map(name => ({ ...resolved,
      selector: { ...resolved.selector, stereotype: aliases.name(name) },
    }) as StyleRule) : [resolved];
  });
}

/** Create a canonical model with deterministic aliases. Parsing the new
 * object starts a fresh authoring context and cannot replay old source. */
export function obfuscateDiagram(input: unknown, options: PreprocessOptions = {}): Diagram {
  const original = parseDiagram(input, options);
  const schema = schemaFor('diagram');
  const aliases = new Aliases(schema, original);
  const projected = aliases.project(original, schema) as Diagram;
  preserveStereotypeMatches(original, projected, aliases);
  return parseDiagram(projected);
}

export function obfuscateDocumentSet(input: unknown, options: PreprocessOptions = {}): DocumentSet {
  const original = parseDocumentSet(input, options);
  const schema = schemaFor('document-set');
  const aliases = new Aliases(schema, original);
  const projected = aliases.project(original, schema) as DocumentSet;
  original.documents.forEach((entry, index) => preserveStereotypeMatches(entry.diagram, projected.documents[index]!.diagram, aliases));
  return parseDocumentSet(projected);
}

export function obfuscate(input: unknown, options: PreprocessOptions = {}): Diagram | DocumentSet {
  return isDocumentSetInput(input) ? obfuscateDocumentSet(input, options) : obfuscateDiagram(input, options);
}
