import { z } from 'zod';
import { getUmlMetamodelCatalog } from './catalog.js';
import { NativeRedefinitionIndex } from './redefinitions.js';
import { orderedNativeSubset } from './ordered.js';
import { SemanticDataError, SemanticReferenceIndex, type SemanticDiagnostic } from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { SemanticWorkspaceBindings } from './workspace.js';

export const nativeMemberViewOptionsSchema = z.strictObject({
  showInheritedMembers: z
    .boolean()
    .optional()
    .describe(
      'Opt-in native251 inherited Property/Operation rows;default false. Operations also need showOperations.',
    )
    .meta({ default: false }),
  showMemberModifiers: z
    .boolean()
    .optional()
    .describe(
      'Opt-in native251 explicit redefines/subsets/union member notation and identity bindings;default false.',
    )
    .meta({ default: false }),
  maxMemberSteps: z
    .number()
    .int()
    .min(1)
    .max(Number.MAX_SAFE_INTEGER)
    .optional()
    .describe('Shared selected Feature/query/redefinition/notation/text work;default100000.')
    .meta({ default: 100000 }),
});
export function parseNativeMemberViewOptions(input: unknown) {
  const fields = input as Record<string, unknown>;
  const parsed = nativeMemberViewOptionsSchema.safeParse({
    showInheritedMembers: fields?.showInheritedMembers,
    showMemberModifiers: fields?.showMemberModifiers,
    maxMemberSteps: fields?.maxMemberSteps,
  });
  if (!input || typeof input !== 'object' || Array.isArray(input) || !parsed.success)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'native-member-view-options',
        path: '/options',
        message:
          'Member options require boolean display flags and a positive safe-integer maxMemberSteps.',
        hint: 'Use showInheritedMembers/showMemberModifiers:boolean and maxMemberSteps(default100000).',
      },
    ]);
  return {
    showInheritedMembers: parsed.data.showInheritedMembers === true,
    showMemberModifiers: parsed.data.showMemberModifiers === true,
    maxMemberSteps: parsed.data.maxMemberSteps ?? 100000,
  };
}
export interface NativeMemberViewBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly memberKey: string;
  readonly member: UmlModelIdentity;
  readonly viewClassifier: UmlModelIdentity;
  readonly declaringClassifier: UmlModelIdentity;
  readonly inherited: boolean;
  readonly redefines: readonly UmlModelIdentity[];
  readonly subsets: readonly UmlModelIdentity[];
  readonly derivedUnion: boolean;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
const compare = (a: UmlModelIdentity, b: UmlModelIdentity) =>
  a.resource < b.resource
    ? -1
    : a.resource > b.resource
      ? 1
      : a.ref < b.ref
        ? -1
        : a.ref > b.ref
          ? 1
          : 0;

/** Select native members and format their relationship and origin captions. */
export class NativeMemberViews {
  readonly bindings: NativeMemberViewBinding[] = [];
  #references: SemanticReferenceIndex;
  #catalog = getUmlMetamodelCatalog('2.5.1');
  #features = new Map<string, readonly UmlModelIdentity[]>();
  #paths = new Map<string, string>();
  #redefinitions?: NativeRedefinitionIndex;
  #checked = new Set<string>();
  #steps = 0;
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly options: ReturnType<typeof parseNativeMemberViewOptions>,
  ) {
    this.#references = new SemanticReferenceIndex(bound.document.model);
    for (const [ri, r] of bound.document.model.resources.entries())
      for (const [ei, e] of r.elements.entries())
        this.#paths.set(
          key({ resource: r.uri, ref: e.id }),
          `/model/resources/${ri}/elements/${ei}`,
        );
  }
  spend(amount = 1): void {
    this.#steps += amount;
    if (this.#steps > this.options.maxMemberSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'native-member-view-budget',
          path: '/options/maxMemberSteps',
          message: `Member projection exhausted its shared ${this.options.maxMemberSteps}-step budget.`,
          hint: 'Increase maxMemberSteps or select fewer inherited/modifier rows;no partial bundle is returned.',
        },
      ]);
  }
  #fail(
    id: UmlModelIdentity,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'inconclusive',
  ): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category,
        code,
        path: (this.#paths.get(key(id)) ?? '/model') + '/properties/' + field,
        resourceUri: id.resource,
        elementId: id.ref,
        message,
        hint: 'Supply complete native ordered ownership/feature/redefinition facts;no missing order,origin or compatibility is guessed.',
      },
    ]);
  }
  #node(id: UmlModelIdentity) {
    const result = this.#references.resolve(id);
    if (!result.ok) throw new SemanticDataError([result.diagnostic]);
    return result.element;
  }
  select(
    owner: UmlModelIdentity,
    field: 'ownedAttribute' | 'ownedOperation',
  ): readonly UmlModelIdentity[] {
    this.spend();
    const element = this.#node(owner),
      members = this.bound.relations().referenceSet(owner, field);
    this.spend(members.length);
    const owned = orderedNativeSubset({
      members,
      stored: element.properties[field],
      spend: () => this.spend(),
      resolve: (atom) => {
        const a = atom as { ref: string; resource?: string };
        return { resource: a.resource ?? owner.resource, ref: a.ref };
      },
      missingOrder: () => {
        try {
          this.#fail(
            owner,
            field,
            'native-member-order-inconclusive',
            'Multiple direct members have no established native order.',
          );
        } catch (error) {
          return error as SemanticDataError;
        }
      },
    });
    if (!this.options.showInheritedMembers) return owned;
    let features = this.#features.get(key(owner));
    if (!features) {
      features = this.bound.classifiers().allFeatures(owner, undefined, () => this.spend());
      this.#features.set(key(owner), features);
    }
    const own = new Set(owned.map(key)),
      kind = field === 'ownedAttribute' ? 'Property' : 'Operation',
      inherited: UmlModelIdentity[] = [];
    for (const feature of features) {
      this.spend();
      if (own.has(key(feature)) || !this.#catalog.isSubtypeOf(this.#node(feature).metaclass, kind))
        continue;
      const declaring = this.bound.ownership().ownerOf(feature);
      if (!declaring)
        this.#fail(
          feature,
          'owner',
          'native-member-origin-inconclusive',
          'A selected inherited Feature has no established declaring owner.',
        );
      if (key(declaring) !== key(owner)) inherited.push(feature);
    }
    // UML 2.5.1 §9.2.3.2 establishes membership through generalization.
    // Direct members retain their stored order. Inherited members form a
    // set, so sort qualified identities solely for stable presentation.
    return [...owned, ...inherited.sort(compare)];
  }
  notation(
    member: UmlModelIdentity,
    owner: UmlModelIdentity,
    presentationId: string,
    occurrenceId: string,
    memberKey: string,
  ): { prefix: string; suffix: string } {
    this.spend();
    const element = this.#node(member),
      declaring = this.bound.ownership().ownerOf(member);
    if (!declaring)
      this.#fail(
        member,
        'owner',
        'native-member-origin-inconclusive',
        'A selected member has no native declaring owner.',
      );
    const redefines = this.bound.relations().referenceSet(member, 'redefinedElement'),
      subsets =
        element.metaclass === 'Property'
          ? this.bound.relations().referenceSet(member, 'subsettedProperty')
          : [];
    this.spend(redefines.length + subsets.length);
    if (redefines.length && !this.#checked.has(key(member))) {
      this.#redefinitions ??= new NativeRedefinitionIndex(this.bound.relations(), {
        maxSteps: this.options.maxMemberSteps,
        consumeWork: () => this.spend(),
      });
      const report = this.#redefinitions.inspectReferences([member]);
      if (report.diagnostics.length)
        throw new SemanticDataError(
          report.diagnostics.map((d) => ({
            ...d,
            path: d.path.startsWith('/model') ? d.path : '/model' + d.path,
          })),
        );
      this.#checked.add(key(member));
    }
    const inherited = key(declaring) !== key(owner),
      derivedUnion = element.properties.isDerivedUnion?.[0] === true;
    const name = (target: UmlModelIdentity) => {
      const node = this.#node(target),
        owner = this.bound.ownership().ownerOf(target),
        parent = owner ? this.#node(owner).properties.name?.[0] : undefined;
      return (
        (parent === undefined ? '' : String(parent) + '::') +
        String(node.properties.name?.[0] ?? target.ref)
      );
    };
    const modifiers = this.options.showMemberModifiers
      ? [
          ...(derivedUnion ? ['union'] : []),
          ...[...subsets].sort(compare).map((id) => 'subsets ' + name(id)),
          ...[...redefines].sort(compare).map((id) => 'redefines ' + name(id)),
        ]
      : [];
    // An inherited row references the same model element as its declaring
    // classifier's row. Keep both classifiers in the output binding.
    const prefix = inherited ? '^ ' : '',
      suffix = modifiers.length ? ' {' + modifiers.join(', ') + '}' : '';
    this.spend(prefix.length + suffix.length);
    this.bindings.push({
      presentationId,
      occurrenceId,
      memberKey,
      member,
      viewClassifier: owner,
      declaringClassifier: declaring,
      inherited,
      redefines,
      subsets,
      derivedUnion,
    });
    return { prefix, suffix };
  }
  text(member: UmlModelIdentity, text: string): string {
    this.spend(text.length + 1);
    if (text.length > 8000)
      this.#fail(
        member,
        'name',
        'native-member-character-limit',
        'A composed member caption exceeds8000characters.',
      );
    return text;
  }
}
