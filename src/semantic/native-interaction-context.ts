import { SemanticWorkspaceBindings, type UmlModelWorkspace } from './workspace.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { z } from 'zod';
import { nativeDefault } from './defaults.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  semanticResourceUriSchema,
  type SemanticDiagnostic,
  type UmlModelElement,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  NativeValueSpecificationIndex,
  type NativeValueQueryName,
} from './value-specifications.js';
export interface NativeInteractionOptions {
  readonly interaction: UmlModelIdentity;
  readonly maxInteractionSteps?: number;
  readonly maxReferenceFacts?: number;
}
export interface NativeInteractionWork {
  used: number;
  limit: number;
}
export interface NativeInteractionTrustedContext {
  readonly bound: SemanticWorkspaceBindings;
  readonly work: NativeInteractionWork;
  readonly allowStateInvariants?: boolean;
}
export interface NativeInteractionValue {
  readonly element: UmlModelIdentity;
  readonly metaclass: string;
  readonly caption: string;
  readonly body?: readonly string[];
  readonly languages?: readonly string[];
}
export const interactionKey = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
export const nativeInteractionIdentitySchema = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
/** Bounds native fact lookups and keeps ValueSpecification captions passive. */
export class NativeInteractionContext {
  readonly bound: SemanticWorkspaceBindings;
  readonly catalog: ReturnType<typeof getUmlMetamodelCatalog>;
  readonly references: SemanticReferenceIndex;
  readonly max: number;
  readonly work: NativeInteractionWork;
  get used() {
    return this.work.used;
  }
  #paths = new Map<string, string>();
  #values?: NativeValueSpecificationIndex;
  constructor(
    workspace: UmlModelWorkspace,
    readonly options: NativeInteractionOptions,
    trusted?: NativeInteractionTrustedContext,
  ) {
    if (!options || !nativeInteractionIdentitySchema.safeParse(options.interaction).success)
      this.fail(
        undefined,
        '/options/interaction',
        'native-interaction-options',
        'Select an explicit qualified Interaction identity.',
        'malformed-transport',
      );
    this.max = options.maxInteractionSteps ?? 100000;
    if (!Number.isSafeInteger(this.max) || this.max < 1)
      this.fail(
        options.interaction,
        'maxInteractionSteps',
        'native-interaction-options',
        'maxInteractionSteps must be a positive safe integer.',
        'malformed-transport',
      );
    this.work = trusted?.work ?? { used: 0, limit: this.max };
    if (workspace.model.umlVersion !== '2.5.1')
      this.fail(
        options.interaction,
        'umlVersion',
        'native-interaction-version',
        'The finite native Interaction adapter requires explicit UML2.5.1.',
        'unsupported-capability',
      );
    this.bound = trusted?.bound ?? new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: options.maxReferenceFacts,
      maxClassifierSteps: this.max,
    });
    this.catalog = getUmlMetamodelCatalog(this.bound.document.model.umlVersion);
    this.references = new SemanticReferenceIndex(this.bound.document.model);
    for (const [ri, r] of this.bound.document.model.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.spend();
        this.#paths.set(
          interactionKey({ resource: r.uri, ref: e.id }),
          `/model/resources/${ri}/elements/${ei}`,
        );
      }
  }
  spend(amount = 1) {
    if ((this.work.used += amount) > this.work.limit)
      this.fail(
        this.options.interaction,
        'maxInteractionSteps',
        'native-interaction-budget',
        'The shared native Interaction work allowance was exhausted.',
        'inconclusive',
      );
  }
  fail(
    id: UmlModelIdentity | undefined,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path:
          (id ? (this.#paths.get(interactionKey(id)) ?? '/interaction') : '') +
          (field ? (field.startsWith('/') ? field : '/properties/' + field) : ''),
        ...(id ? { resourceUri: id.resource, elementId: id.ref } : {}),
        message,
        hint:
          category === 'inconclusive'
            ? 'Increase the shared work allowance or supply explicit ordered native facts;no partial description was returned.'
            : 'Repair the actual native owner,coverage,MessageEnd,signature or fragment reference;names and drawing order do not create native facts.',
      },
    ]);
  }
  node(id: UmlModelIdentity): UmlModelElement {
    this.spend();
    const r = this.references.resolve(id);
    if (!r.ok) throw new SemanticDataError([r.diagnostic]);
    return r.element;
  }
  refs(id: UmlModelIdentity, field: string) {
    this.spend();
    const a = this.bound.relations().referenceSet(id, field);
    this.spend(a.length);
    return a;
  }
  one(id: UmlModelIdentity, field: string, required = false) {
    const a = this.refs(id, field);
    if (a.length > 1 || (required && a.length !== 1))
      this.fail(
        id,
        field,
        'native-interaction-cardinality',
        'Expected ' + (required ? 'one' : 'at most one') + ' actual ' + field + ' reference.',
      );
    return a[0];
  }
  ordered(id: UmlModelIdentity, field: string) {
    const native = this.refs(id, field),
      raw = this.node(id).properties[field];
    if (!this.catalog.property(this.node(id).metaclass, field).ordered)
      this.fail(
        id,
        field,
        'native-interaction-order-basis',
        'The selected field has no ordered native basis.',
        'unsupported-capability',
      );
    // The UML 2.5.1 abstract syntax declares Interaction::fragment{ordered}. The
    // inverse relation can recover membership, but it cannot recover positions.
    if (raw === undefined) {
      if (native.length)
        this.fail(
          id,
          field,
          'native-interaction-order-unavailable',
          'Inverse facts do not supply the ordered native sequence.',
          'inconclusive',
        );
      return [];
    }
    const rows = raw.map((a) => {
      this.spend();
      if (!a || typeof a !== 'object' || !('ref' in a))
        this.fail(
          id,
          field,
          'native-interaction-reference',
          'An ordered native field requires actual references.',
        );
      return { resource: a.resource ?? id.resource, ref: a.ref };
    });
    const nativeIds = new Set(
      native.map((id) => {
        this.spend();
        return interactionKey(id);
      }),
    );
    if (
      rows.length !== native.length ||
      new Set(rows.map(interactionKey)).size !== rows.length ||
      rows.some((id) => {
        this.spend();
        return !nativeIds.has(interactionKey(id));
      })
    )
      this.fail(
        id,
        field,
        'native-interaction-order-unavailable',
        'The stored ordered references do not describe the complete native field.',
        'inconclusive',
      );
    return rows;
  }
  owner(id: UmlModelIdentity) {
    this.spend();
    return this.bound.ownership().ownerOf(id);
  }
  requireOwner(id: UmlModelIdentity, owner: UmlModelIdentity) {
    if (interactionKey(this.owner(id) ?? { resource: '', ref: '' }) !== interactionKey(owner))
      this.fail(
        id,
        'owner',
        'native-interaction-owner',
        'The native composite owner does not match the selected Interaction/fragment role.',
      );
  }
  scalar(id: UmlModelIdentity, field: string) {
    const n = this.node(id);
    return (
      n.properties[field]?.[0] ??
      nativeDefault(this.catalog.property(n.metaclass, field), this.catalog)
    );
  }
  text(id: UmlModelIdentity, field: string, value: string) {
    this.spend(value.length + 1);
    if (value.length > 8000)
      this.fail(
        id,
        field,
        'native-interaction-caption-limit',
        'A passive Interaction caption exceeds8000characters.',
        'inconclusive',
      );
    return value;
  }
  name(id: UmlModelIdentity) {
    const n = this.node(id),
      value = n.properties.name?.[0];
    return this.text(id, 'name', typeof value === 'string' ? value : id.ref);
  }
  value(id: UmlModelIdentity): NativeInteractionValue {
    const n = this.node(id);
    if (!this.catalog.isSubtypeOf(n.metaclass, 'ValueSpecification'))
      this.fail(
        id,
        '',
        'native-interaction-value-kind',
        'The native caption requires an actual ValueSpecification.',
      );
    // UML 2.5.1 §8.6.16.4 defines OpaqueExpression body and language together.
    // The caption preserves both lists as text and leaves evaluation to a caller.
    if (n.metaclass === 'OpaqueExpression') {
      const strings = (field: string) =>
        (n.properties[field] ?? []).map((v) => {
          if (typeof v !== 'string')
            this.fail(
              id,
              field,
              'native-interaction-caption-kind',
              'Opaque body/language fields require strings.',
            );
          return this.text(id, field, v as string);
        });
      const body = strings('body'),
        languages = strings('language');
      return {
        element: id,
        metaclass: n.metaclass,
        body,
        languages,
        caption: this.text(id, 'body', body.length ? body.join('\n') : this.name(id)),
      };
    }
    const query = (
      {
        LiteralBoolean: 'booleanValue',
        LiteralInteger: 'integerValue',
        LiteralReal: 'realValue',
        LiteralString: 'stringValue',
        LiteralUnlimitedNatural: 'unlimitedValue',
      } as Record<string, NativeValueQueryName>
    )[n.metaclass];
    this.#values ??= new NativeValueSpecificationIndex(this.bound.document.model, {
      maxSteps: this.max,
      consumeWork: () => this.spend(),
    });
    if (n.metaclass === 'LiteralNull') {
      if (!this.#values.isNull(id))
        this.fail(
          id,
          '',
          'native-interaction-value-unavailable',
          'LiteralNull has no established denotation.',
          'inconclusive',
        );
      return { element: id, metaclass: n.metaclass, caption: 'null' };
    }
    if (query) {
      const value = this.#values.query(id, query).value;
      if (value.kind === 'null')
        this.fail(
          id,
          'value',
          'native-interaction-value-unavailable',
          'The selected literal has no established denotation.',
          'inconclusive',
        );
      const caption = String('value' in value ? value.value : '*');
      return {
        element: id,
        metaclass: n.metaclass,
        caption: this.text(
          id,
          'value',
          n.metaclass === 'LiteralString' ? JSON.stringify(caption) : caption,
        ),
      };
    }
    return { element: id, metaclass: n.metaclass, caption: this.name(id) };
  }
}
