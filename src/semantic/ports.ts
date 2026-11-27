import { getUmlMetamodelCatalog, type UmlMetamodelCatalog } from './catalog.js';
import { NativeClassifierIndex } from './classifiers.js';
import { nativeWorkConsumer } from './native-work.js';
import { nativeDefault } from './defaults.js';
import { immutableData } from './immutable.js';
import { basicPortInterfaceSet } from './interface-queries.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';
interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
const key = (r: UmlModelIdentity) => JSON.stringify([r.resource, r.ref]);
export interface NativePortReport {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly ports: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullPortSemantics: false;
  readonly fullModelValidation: false;
}
/** UML 2.5.1 §§11.8.14.6–11.8.14.7 define these Port operations and constraints. */
export class NativePortIndex {
  readonly classifiers: NativeClassifierIndex;
  readonly document: UmlModelDocument;
  readonly maxSteps: number;
  readonly capabilities = immutableData({
    interfaceQueries: true,
    conjugation: true,
    queriedDerivedAssertions: true,
    basicInvariants: true,
    standaloneDerivedAssertions: true,
    fullPortSemantics: false,
    fullModelValidation: false,
  } as const);
  #catalog: UmlMetamodelCatalog;
  #references: SemanticReferenceIndex;
  #nodes = new Map<string, Node>();
  #report?: NativePortReport;
  #consumeWork?: () => void;
  constructor(
    input: UmlModelDocument | NativeClassifierIndex,
    options: { readonly maxSteps?: number; readonly consumeWork?: () => void } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(this.maxSteps) || this.maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'invalid-port-work-budget',
          path: '',
          message: 'Port query work budget must be a positive safe integer.',
          hint: 'Supply maxSteps as an explicit positive finite limit.',
        },
      ]);
    this.classifiers =
      input instanceof NativeClassifierIndex
        ? input
        : new NativeClassifierIndex(input, { maxSteps: this.maxSteps, consumeWork: this.#consumeWork });
    this.document = this.classifiers.document;
    this.#catalog = getUmlMetamodelCatalog(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.#consumeWork?.();
        const identity = immutableData({ resource: r.uri, ref: e.id });
        this.#nodes.set(key(identity), {
          identity,
          element: e,
          path: '/resources/' + ri + '/elements/' + ei,
        });
      }
    Object.freeze(this);
  }
  #node(reference: UmlModelReference, fromResourceUri?: string): Node {
    this.#consumeWork?.();
    const r = this.#references.resolve(reference, fromResourceUri);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return this.#nodes.get(key(r.target))!;
  }
  #error(
    node: Node,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): SemanticDataError {
    return new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        message,
        path: node.path + '/properties/' + field,
        resourceUri: node.identity.resource,
        elementId: node.identity.ref,
        hint:
          category === 'inconclusive'
            ? 'Increase the explicit work budget;no complete Interface set was returned.'
            : 'Supply actual native Port Type,dependency and Interface identities;names and captions do not establish these query results.',
      },
    ]);
  }
  #port(reference: UmlModelReference, fromResourceUri?: string): Node {
    const node = this.#node(reference, fromResourceUri);
    if (!this.#catalog.isSubtypeOf(node.element.metaclass, 'Port'))
      throw this.#error(node, 'type', 'not-a-native-port', 'Interface queries require a native Port.');
    return node;
  }
  #work(node: Node, consumeWork?: () => void): () => void {
    let steps = 0;
    return () => {
      this.#consumeWork?.();
      consumeWork?.();
      if (++steps > this.maxSteps)
        throw this.#error(
          node,
          'type',
          'port-work-budget-exhausted',
          'Port Interface query exceeded its ' + this.maxSteps + '-step budget.',
          'inconclusive',
        );
    };
  }
  #basic(node: Node, required: boolean, spend: () => void): readonly UmlModelIdentity[] {
    const type = this.classifiers.relations.referenceSet(node.identity, 'type')[0];
    const result = basicPortInterfaceSet(type ? key(type) : undefined, required, {
      is: (id, metaclass) => this.#catalog.isSubtypeOf(this.#nodes.get(id)!.element.metaclass, metaclass),
      contracts: (id, used) =>
        (used
          ? this.classifiers.allUsedInterfaces(this.#nodes.get(id)!.identity, undefined, spend)
          : this.classifiers.allRealizedInterfaces(this.#nodes.get(id)!.identity, undefined, spend)
        ).map(key),
      spend,
      invalid: (required) =>
        this.#error(
          node,
          'type',
          required ? 'Port-basicRequired-spec' : 'Port-basicProvided-spec',
          'Native null or non-Classifier Port Type makes the OCL receiver/cast query invalid.',
        ),
    });
    return immutableData([...result].map((id) => this.#nodes.get(id)!.identity));
  }
  basicProvided(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    const node = this.#port(reference, fromResourceUri);
    return this.#basic(node, false, this.#work(node, consumeWork));
  }
  basicRequired(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    const node = this.#port(reference, fromResourceUri);
    return this.#basic(node, true, this.#work(node, consumeWork));
  }
  #derived(
    reference: UmlModelReference,
    required: boolean,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    const node = this.#port(reference, fromResourceUri),
      spend = this.#work(node, consumeWork),
      field = required ? 'required' : 'provided';
    // Conjugation swaps the effective queries. The basic queries keep their
    // directions regardless of the stored conjugation flag.
    const conjugated =
      (node.element.properties.isConjugated?.[0] ??
        nativeDefault(this.#catalog.property(node.element.metaclass, 'isConjugated'), this.#catalog)) ===
      true;
    const result = this.#basic(node, required !== conjugated, spend),
      stored = node.element.properties[field];
    if (stored !== undefined) {
      const asserted = new Set<string>();
      for (const atom of stored) {
        spend();
        asserted.add(key(this.#node(atom as UmlModelReference, node.identity.resource).identity));
      }
      if (result.length !== asserted.size || result.some((r) => !asserted.has(key(r))))
        throw this.#error(
          node,
          field,
          'Port-' + field + '.1-spec',
          'Stored ' + field + ' assertions contradict the native Port derivation.',
        );
    }
    return result;
  }
  provided(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    return this.#derived(reference, false, fromResourceUri, consumeWork);
  }
  required(
    reference: UmlModelReference,
    fromResourceUri?: string,
    consumeWork?: () => void,
  ): readonly UmlModelIdentity[] {
    return this.#derived(reference, true, fromResourceUri, consumeWork);
  }
  inspect(): NativePortReport {
    if (this.#report) return this.#report;
    let ports = 0,
      steps = 0,
      active: Node | undefined;
    const diagnostics: SemanticDiagnostic[] = [];
    const spend = () => {
      this.#consumeWork?.();
      if (++steps > this.maxSteps)
        throw this.#error(
          active!,
          'type',
          'port-work-budget-exhausted',
          'Port inspection exceeded its ' + this.maxSteps + '-step budget.',
          'inconclusive',
        );
    };
    const attempt = (check: () => void) => {
      try {
        check();
      } catch (error) {
        if (!(error instanceof SemanticDataError)) throw error;
        diagnostics.push(...error.diagnostics);
      }
    };
    try {
      for (const node of this.#nodes.values()) {
        this.#consumeWork?.();
        if (!this.#catalog.isSubtypeOf(node.element.metaclass, 'Port')) continue;
        active = node;
        spend();
        ports++;
        const aggregation =
          node.element.properties.aggregation?.[0] ??
          nativeDefault(this.#catalog.property(node.element.metaclass, 'aggregation'), this.#catalog);
        if (aggregation !== 'composite')
          diagnostics.push(
            ...this.#error(
              node,
              'aggregation',
              'Port-port_aggregation',
              'A native Port requires composite aggregation;the inherited none default is not overridden.',
            ).diagnostics,
          );
        attempt(() => {
          spend();
          const type = this.classifiers.relations.referenceSet(node.identity, 'type')[0],
            defaults = this.classifiers.relations.referenceSet(node.identity, 'defaultValue');
          if (
            defaults.length &&
            (!type || this.#catalog.isSubtypeOf(this.#node(type).element.metaclass, 'Interface'))
          )
            diagnostics.push(
              ...this.#error(
                node,
                'defaultValue',
                'Port-default_value',
                'An Interface or native-null Type cannot satisfy the Port defaultValue implication when a default is present.',
              ).diagnostics,
            );
        });
        attempt(() => {
          spend();
          const owner = this.classifiers.relations.referenceSet(node.identity, 'owner')[0],
            encapsulated = this.classifiers.relations.associationEndSet(
              node.identity,
              'A_ownedPort_encapsulatedClassifier-encapsulatedClassifier',
            )[0];
          if ((owner ? key(owner) : undefined) !== (encapsulated ? key(encapsulated) : undefined))
            diagnostics.push(
              ...this.#error(
                node,
                'owner',
                'Port-encapsulated_owner',
                'The actual Port owner must equal its native EncapsulatedClassifier role identity.',
              ).diagnostics,
            );
        });
        // An absent assertion does not demand evaluation of an invalid nullable
        // query. Explicit assertions are checked even without any CallAction.
        for (const field of ['provided', 'required'] as const)
          if (node.element.properties[field] !== undefined)
            attempt(() => {
              this.#derived(node.identity, field === 'required', undefined, spend);
            });
      }
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
    }
    return (this.#report = immutableData({
      status: diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : diagnostics.length
          ? 'inconclusive'
          : 'pass-facet',
      ports,
      diagnostics,
      fullPortSemantics: false,
      fullModelValidation: false,
    }));
  }
  assertPorts(): void {
    const report = this.inspect();
    if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics);
  }
}
