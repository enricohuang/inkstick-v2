import { NativeRedefinitionIndex, type NativeRedefinitionDecision } from './redefinitions.js';
import type { UmlModelIdentity } from './ownership.js';
import { SemanticDataError, type UmlModelElement } from './resources.js';
import type { SemanticWorkspaceBindings } from './workspace.js';

export interface NativeAssociationModifierTarget {
  readonly property: UmlModelIdentity;
  readonly owner?: UmlModelIdentity;
  readonly name?: string;
  readonly label: string;
}
export interface NativeAssociationEndModifierBinding {
  readonly derived: boolean;
  readonly derivedUnion: boolean;
  readonly subsets: readonly NativeAssociationModifierTarget[];
  readonly redefines: readonly NativeAssociationModifierTarget[];
  readonly redefinitionDecisions: readonly NativeRedefinitionDecision[];
  readonly prefix: string;
  readonly suffix: string;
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

/**
 * UML 2.5.1 §11.5.4 uses Property notation (§9.5.4) at an Association
 * end. Keep the qualified subset/redefinition targets when forming the
 * caption, and use the native redefinition index for conformance.
 */
export class NativeAssociationEndModifiers {
  #redefinitions?: NativeRedefinitionIndex;
  #checked = new Map<string, readonly NativeRedefinitionDecision[]>();
  constructor(
    readonly bound: SemanticWorkspaceBindings,
    readonly maxSteps: number,
    readonly work: { spend(amount?: number): void; node(id: UmlModelIdentity): UmlModelElement },
  ) {}
  #target(identity: UmlModelIdentity): NativeAssociationModifierTarget {
    this.work.spend();
    const node = this.work.node(identity),
      owner = this.bound.ownership().ownerOf(identity);
    const parent = owner ? this.work.node(owner).properties.name?.[0] : undefined;
    const name = node.properties.name?.[0] as string | undefined;
    const label =
      (parent === undefined ? '' : String(parent) + '::') +
      (name ?? identity.resource + '#' + identity.ref);
    this.work.spend(label.length);
    return {
      property: identity,
      ...(owner ? { owner } : {}),
      ...(name === undefined ? {} : { name }),
      label,
    };
  }
  notation(end: UmlModelIdentity, property: UmlModelElement): NativeAssociationEndModifierBinding {
    this.work.spend();
    const relations = this.bound.relations();
    const redefines = [...relations.referenceSet(end, 'redefinedElement')].sort(compare),
      subsets = [...relations.referenceSet(end, 'subsettedProperty')].sort(compare);
    this.work.spend(redefines.length + subsets.length);
    let decisions = this.#checked.get(key(end)) ?? [];
    if (redefines.length && !this.#checked.has(key(end))) {
      this.#redefinitions ??= new NativeRedefinitionIndex(relations, {
        maxSteps: this.maxSteps,
        consumeWork: () => this.work.spend(),
      });
      const report = this.#redefinitions.inspectReferences([end]);
      if (report.diagnostics.length)
        throw new SemanticDataError(
          report.diagnostics.map((d) => ({
            ...d,
            path: d.path.startsWith('/model') ? d.path : '/model' + d.path,
          })),
        );
      decisions = [...report.decisions].sort(
        (a, b) => compare(a.redefined, b.redefined) || compare(a.redefining, b.redefining),
      );
      this.work.spend(decisions.length);
      this.#checked.set(key(end), decisions);
    }
    const derived = property.properties.isDerived?.[0] === true,
      derivedUnion = property.properties.isDerivedUnion?.[0] === true;
    const subsetTargets = subsets.map((id) => this.#target(id)),
      redefinedTargets = redefines.map((id) => this.#target(id));
    const modifiers = [
      ...(derivedUnion ? ['union'] : []),
      ...subsetTargets.map((t) => 'subsets ' + t.label),
      ...redefinedTargets.map((t) => 'redefines ' + t.label),
    ];
    const prefix = derived ? '/' : '',
      suffix = modifiers.length ? ' {' + modifiers.join(', ') + '}' : '';
    this.work.spend(prefix.length + suffix.length + 1);
    return {
      derived,
      derivedUnion,
      subsets: subsetTargets,
      redefines: redefinedTargets,
      redefinitionDecisions: decisions,
      prefix,
      suffix,
    };
  }
}
