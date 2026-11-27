import { assertPassiveQueryData } from './passive-query-data.js';
import { z } from 'zod';
import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { NativeReferenceRelations } from './relations.js';
import {
  parseUmlModelJson,
  readSemanticJson,
  semanticReferenceSchema,
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';

export const nativeValueQueryNames = immutableData([
  'isComputable',
  'isNull',
  'booleanValue',
  'integerValue',
  'realValue',
  'stringValue',
  'unlimitedValue',
] as const);
export type NativeValueQueryName = (typeof nativeValueQueryNames)[number];
export type NativeValueQueryValue =
  | { readonly kind: 'boolean'; readonly value: boolean }
  | { readonly kind: 'integer' | 'real' | 'string' | 'unlimitedNatural'; readonly value: string }
  | { readonly kind: 'null' };
export interface NativeValueQueryRequest {
  readonly value: UmlModelReference;
  readonly query: NativeValueQueryName;
}
export interface NativeValueQueryResult {
  readonly status: 'computed';
  readonly source: UmlModelIdentity;
  readonly query: NativeValueQueryName;
  readonly nativeOperation: string;
  readonly value: NativeValueQueryValue;
  readonly fullValueSemantics: false;
  readonly fullModelValidation: false;
}
interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const problem = (
  code: string,
  message: string,
  path: string,
  category: SemanticDiagnostic['category'] = 'malformed-transport',
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      path,
      message,
      hint:
        category === 'inconclusive'
          ? 'Repair an invalid native query input or increase the explicit work/output limit;no partial request batch is returned.'
          : 'Use passive native value references and a supported query;no opaque code or type/name inference is performed.',
    },
  ]);
function passive(input: unknown): void {
  assertPassiveQueryData(input, 'Value-query', (kind, message) =>
    problem(
      kind === 'budget' ? 'value-query-transport-budget-exhausted' : 'non-passive-value-query',
      message,
      '/options/valueQueries',
      kind === 'budget' ? 'inconclusive' : 'malformed-transport',
    ),
  );
}

export function parseNativeValueQueryRequests(input: unknown): readonly NativeValueQueryRequest[] {
  const data = readSemanticJson(input);
  passive(data);
  if (Array.isArray(data) && data.length > 64)
    throw problem(
      'value-query-request-limit',
      'At most64explicit value queries are evaluated per request.',
      '/options/valueQueries',
      'inconclusive',
    );
  const parsed = z
    .array(z.strictObject({ value: semanticReferenceSchema, query: z.string().min(1) }))
    .safeParse(data);
  if (!parsed.success)
    throw problem(
      'invalid-value-query-requests',
      'Supply an array of {value:{resource?,ref},query} records.',
      '/options/valueQueries',
    );
  for (const [r, q] of parsed.data.entries())
    if (!(nativeValueQueryNames as readonly string[]).includes(q.query))
      throw problem(
        q.query === 'isCompatibleWith' ? 'native-value-query-unavailable' : 'invalid-value-query',
        'The requested native value operation is not implemented: ' + q.query + '.',
        '/options/valueQueries/' + r + '/query',
        q.query === 'isCompatibleWith' ? 'unsupported-capability' : 'malformed-transport',
      );
  return immutableData(parsed.data as NativeValueQueryRequest[]);
}

/** Interpret the ValueSpecification operations defined in OMG UML 2.5.1 §§8.2.3 and 8.6.22. */
export class NativeValueSpecificationIndex {
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly maxStringLength: number;
  readonly capabilities = immutableData({
    nativeVersions: ['2.5', '2.5.1'],
    primitiveQueries: true,
    stringExpressionQuery: true,
    exactNumericAtoms: true,
    sharedBatchBudget: true,
    opaqueCodeExecution: false,
    fullValueSemantics: false,
    fullModelValidation: false,
  } as const);
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #relations?: NativeReferenceRelations;
  #consumeWork?: (id: UmlModelIdentity) => void;
  #consumeIndexWork?: () => void;
  constructor(
    input: UmlModelDocument | NativeStoredPropertyIndex | NativeReferenceRelations,
    options: {
      readonly maxSteps?: number;
      readonly maxStringLength?: number;
      readonly consumeWork?: (id: UmlModelIdentity) => void;
      readonly consumeIndexWork?: () => void;
    } = {},
  ) {
    this.maxSteps = options.maxSteps ?? 100000;
    this.maxStringLength = options.maxStringLength ?? 1000000;
    if (
      !Number.isSafeInteger(this.maxSteps) ||
      this.maxSteps < 1 ||
      !Number.isSafeInteger(this.maxStringLength) ||
      this.maxStringLength < 1
    )
      throw problem(
        'invalid-value-query-budget',
        'Value-query work and output budgets need positive safe integers.',
        '/options',
      );
    if (options.consumeWork !== undefined && typeof options.consumeWork !== 'function')
      throw problem(
        'invalid-value-query-work-consumer',
        'consumeWork must be a host function.',
        '/options/consumeWork',
      );
    if (options.consumeIndexWork !== undefined && typeof options.consumeIndexWork !== 'function')
      throw problem(
        'invalid-value-index-work-consumer',
        'consumeIndexWork must be a host function.',
        '/options/consumeIndexWork',
      );
    this.#consumeIndexWork = options.consumeIndexWork;
    const doc =
      input instanceof NativeStoredPropertyIndex || input instanceof NativeReferenceRelations
        ? input.document
        : parseUmlModelJson(input);
    if (doc.umlVersion !== '2.5' && doc.umlVersion !== '2.5.1')
      throw problem(
        'native-value-query-policy-unavailable',
        'The exact value-query policy for native UML ' + doc.umlVersion + ' is not implemented.',
        '/umlVersion',
        'unsupported-capability',
      );
    const properties =
      input instanceof NativeStoredPropertyIndex
        ? input
        : new NativeStoredPropertyIndex(doc, { consumeWork: this.#consumeIndexWork });
    properties.assertStoredProperties();
    this.document = properties.document;
    this.#catalog = getUmlMetamodelCatalog(doc.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    this.#consumeWork = options.consumeWork;
    if (input instanceof NativeReferenceRelations) this.#relations = input;
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.#consumeIndexWork?.();
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.#nodes.set(key(identity), {
          identity,
          element: e,
          path: '/resources/' + ri + '/elements/' + ei,
        });
      }
    Object.freeze(this);
  }
  #issue(
    n: Node,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'inconclusive',
  ): SemanticDataError {
    return new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path: n.path + (code === 'not-a-value-specification' ? '/metaclass' : ''),
        resourceUri: n.identity.resource,
        elementId: n.identity.ref,
        message,
        hint:
          category === 'invalid-model'
            ? 'Use an actual native ValueSpecification receiver.'
            : 'Repair native ordered String components or increase the explicit analysis limit;opaque bodies remain passive and no partial query batch is returned.',
      },
    ]);
  }
  #node(reference: UmlModelReference, from?: string): Node {
    this.#consumeIndexWork?.();
    const r = this.#references.resolve(reference, from);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    const n = this.#nodes.get(key(r.target))!;
    if (!this.#catalog.isSubtypeOf(n.element.metaclass, 'ValueSpecification'))
      throw this.#issue(
        n,
        'not-a-value-specification',
        'The native query receiver must be a ValueSpecification.',
        'invalid-model',
      );
    return n;
  }
  #work(): (n: Node) => void {
    let steps = 0;
    return (n) => {
      this.#consumeIndexWork?.();
      if (++steps > this.maxSteps)
        throw this.#issue(
          n,
          'native-value-query-work-budget-exhausted',
          'Native value queries exceeded the shared ' + this.maxSteps + '-step budget.',
        );
      this.#consumeWork?.(n.identity);
    };
  }
  // UML 2.5.1 §8.6.22 defines the base query results. Concrete literal
  // overrides depend on the receiver metaclass, even when it has a declared Type.
  #owner(n: Node, query: NativeValueQueryName): string {
    const type = n.element.metaclass;
    if (type === 'StringExpression' && query === 'stringValue') return type;
    if (type === 'LiteralNull' && query === 'isNull') return type;
    if (
      query === 'isComputable' &&
      [
        'LiteralBoolean',
        'LiteralInteger',
        'LiteralReal',
        'LiteralString',
        'LiteralUnlimitedNatural',
        'LiteralNull',
      ].includes(type)
    )
      return type;
    if (
      (
        {
          LiteralBoolean: 'booleanValue',
          LiteralInteger: 'integerValue',
          LiteralReal: 'realValue',
          LiteralString: 'stringValue',
          LiteralUnlimitedNatural: 'unlimitedValue',
        } as Record<string, string>
      )[type] === query
    )
      return type;
    return 'ValueSpecification';
  }
  #scalar(n: Node, query: NativeValueQueryName): NativeValueQueryValue {
    const owner = this.#owner(n, query);
    if (query === 'isComputable') return { kind: 'boolean', value: owner !== 'ValueSpecification' };
    if (query === 'isNull') return { kind: 'boolean', value: owner === 'LiteralNull' };
    if (owner === 'ValueSpecification') return { kind: 'null' };
    const atom =
      n.element.properties.value?.[0] ??
      nativeDefault(this.#catalog.property(n.element.metaclass, 'value'), this.#catalog);
    if (atom === undefined) return { kind: 'null' };
    if (typeof atom === 'boolean') return { kind: 'boolean', value: atom };
    if (typeof atom === 'string') return { kind: 'string', value: atom };
    if ('integer' in atom)
      return {
        kind: owner === 'LiteralUnlimitedNatural' ? 'unlimitedNatural' : 'integer',
        value: BigInt(atom.integer).toString(),
      };
    if ('real' in atom) return { kind: 'real', value: atom.real };
    if ('unlimited' in atom) return { kind: 'unlimitedNatural', value: '*' };
    throw this.#issue(
      n,
      'native-value-query-interpretation-unavailable',
      'The selected literal atom has no implemented native query interpretation.',
    );
  }
  #children(n: Node, spend: (n: Node) => void): Node[] {
    this.#relations ??= new NativeReferenceRelations(this.document, { consumeWork: this.#consumeIndexWork });
    // UML 2.5.1 §8.6.17.5 selects subExpression before operand.
    // Reference closure can establish membership. Stored order establishes concatenation order.
    const sub = this.#relations.referenceSet(n.identity, 'subExpression'),
      field = sub.length ? 'subExpression' : 'operand',
      values = sub.length ? sub : this.#relations.referenceSet(n.identity, 'operand');
    spend(n);
    const stored = n.element.properties[field];
    if (values.length > 1 && stored === undefined)
      throw this.#issue(
        n,
        'native-value-query-order-inconclusive',
        'The native ordered ' + field + ' membership has no established stored sequence.',
      );
    return (stored === undefined ? values : (stored as readonly UmlModelReference[])).map((ref) => {
      spend(n);
      return this.#node(ref, n.identity.resource);
    });
  }
  #compute(n: Node, query: NativeValueQueryName, spend: (n: Node) => void): NativeValueQueryValue {
    spend(n);
    if (this.#owner(n, query) !== 'StringExpression') {
      const v = this.#scalar(n, query);
      if (v.kind === 'string' && v.value.length > this.maxStringLength)
        throw this.#issue(
          n,
          'native-value-string-budget-exhausted',
          'A String result exceeds the explicit output budget.',
        );
      return v;
    }
    // Keep active ancestors and shared budgets explicit so deeply nested expressions
    // report a model diagnostic without exhausting the host call stack.
    type Frame = { node: Node; children: Node[]; at: number; chunks: string[]; length: number };
    const active = new Set<string>(),
      stack: Frame[] = [];
    const push = (node: Node) => {
      spend(node);
      if (active.has(key(node.identity)))
        throw this.#issue(
          node,
          'native-value-query-recursion-inconclusive',
          'Recursive StringExpression evaluation has no finite result under this request.',
        );
      active.add(key(node.identity));
      stack.push({ node, children: this.#children(node, spend), at: 0, chunks: [], length: 0 });
    };
    const append = (f: Frame, value: NativeValueQueryValue) => {
      spend(f.node);
      if (value.kind !== 'string')
        throw this.#issue(
          f.node,
          'StringExpression-stringValue-spec',
          'Native String concatenation has a null/non-String component and yields OCL invalid.',
        );
      f.length += value.value.length;
      if (f.length > this.maxStringLength)
        throw this.#issue(
          f.node,
          'native-value-string-budget-exhausted',
          'StringExpression concatenation exceeds the explicit output budget.',
        );
      f.chunks.push(value.value);
    };
    push(n);
    while (stack.length) {
      const f = stack.at(-1)!;
      spend(f.node);
      if (f.at < f.children.length) {
        const child = f.children[f.at++]!;
        if (this.#owner(child, 'stringValue') === 'StringExpression') push(child);
        else append(f, this.#compute(child, 'stringValue', spend));
        continue;
      }
      const result: NativeValueQueryValue = { kind: 'string', value: f.chunks.join('') };
      active.delete(key(f.node.identity));
      stack.pop();
      if (stack.length) append(stack.at(-1)!, result);
      else return result;
    }
    throw this.#issue(
      n,
      'native-value-query-interpretation-unavailable',
      'No native String result was produced.',
    );
  }
  #query(
    reference: UmlModelReference,
    query: NativeValueQueryName,
    spend: (n: Node) => void,
    from?: string,
  ): NativeValueQueryResult {
    if (!(nativeValueQueryNames as readonly string[]).includes(query))
      throw problem(
        (query as string) === 'isCompatibleWith' ? 'native-value-query-unavailable' : 'invalid-value-query',
        'Unknown or unimplemented native value query: ' + query + '.',
        '/query',
        (query as string) === 'isCompatibleWith' ? 'unsupported-capability' : 'malformed-transport',
      );
    const n = this.#node(reference, from);
    spend(n);
    return immutableData({
      status: 'computed',
      source: n.identity,
      query,
      nativeOperation: this.#owner(n, query) + '-' + query,
      value: this.#compute(n, query, spend),
      fullValueSemantics: false,
      fullModelValidation: false,
    });
  }
  query(reference: UmlModelReference, query: NativeValueQueryName, from?: string): NativeValueQueryResult {
    return this.#query(reference, query, this.#work(), from);
  }
  queryMany(input: unknown): readonly NativeValueQueryResult[] {
    const requests = parseNativeValueQueryRequests(input),
      spend = this.#work();
    return immutableData(requests.map((r) => this.#query(r.value, r.query, spend)));
  }
  isComputable(r: UmlModelReference, from?: string): boolean {
    return (this.query(r, 'isComputable', from).value as { kind: 'boolean'; value: boolean }).value;
  }
  isNull(r: UmlModelReference, from?: string): boolean {
    return (this.query(r, 'isNull', from).value as { kind: 'boolean'; value: boolean }).value;
  }
  booleanValue(r: UmlModelReference, from?: string): boolean | null {
    const v = this.query(r, 'booleanValue', from).value;
    return v.kind === 'boolean' ? v.value : null;
  }
  integerValue(r: UmlModelReference, from?: string): string | null {
    const v = this.query(r, 'integerValue', from).value;
    return v.kind === 'integer' ? v.value : null;
  }
  realValue(r: UmlModelReference, from?: string): string | null {
    const v = this.query(r, 'realValue', from).value;
    return v.kind === 'real' ? v.value : null;
  }
  stringValue(r: UmlModelReference, from?: string): string | null {
    const v = this.query(r, 'stringValue', from).value;
    return v.kind === 'string' ? v.value : null;
  }
  unlimitedValue(r: UmlModelReference, from?: string): string | null {
    const v = this.query(r, 'unlimitedValue', from).value;
    return v.kind === 'unlimitedNatural' ? v.value : null;
  }
}
