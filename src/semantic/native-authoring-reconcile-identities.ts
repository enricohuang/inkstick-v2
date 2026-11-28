import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import type { UmlModelDocument, UmlModelElement } from './resources.js';
import { NativeAuthoringContext } from './native-authoring-context.js';
import type {
  NativeAuthoringAliasDecision,
  NativeAuthoringBinding,
  NativeAuthoringOrigin,
  NativeAuthoringReference,
} from './native-authoring-types.js';
export const reconciliationKey = (id: UmlModelIdentity) =>
  JSON.stringify([id.resource, id.ref]);
export interface ReconciliationEntry {
  readonly identity: UmlModelIdentity;
  readonly node: UmlModelElement;
}
export function reconciliationElements(model: UmlModelDocument) {
  return new Map(
    model.resources.flatMap((r) =>
      r.elements.map((node) => {
        const identity = { resource: r.uri, ref: node.id };
        return [reconciliationKey(identity), { identity, node }] as const;
      }),
    ),
  );
}
export function reconciliationConflict(
  c: NativeAuthoringContext,
  path: string,
  message: string,
): never {
  return c.fail('edit-conflict', 'native-authoring-reconciliation-conflict', path, message);
}
export function reconciliationAlias<
  T extends { readonly alias: string; readonly element: UmlModelIdentity },
>(
  c: NativeAuthoringContext,
  bindings: readonly T[],
  ref: NativeAuthoringReference,
  path: string,
  required = true,
): T | undefined {
  c.spend();
  const name = typeof ref === 'string' ? ref : ref.alias,
    resource = typeof ref === 'string' ? undefined : ref.resource,
    found = bindings.filter(
      (b) => b.alias === name && (resource === undefined || b.element.resource === resource),
    );
  c.spend(bindings.length);
  if (found.length > 1 || (!found.length && required))
    reconciliationConflict(
      c,
      path,
      'Select exactly one existing qualified alias;unknown/ambiguous identity decisions are not guessed.',
    );
  return found[0];
}
export type ReconciliationAliasIdentity = Pick<
  NativeAuthoringBinding,
  'alias' | 'element' | 'path'
>;
export interface ReconciliationRule {
  readonly alias: string;
  readonly previous: string;
  readonly resource: string;
}
export function reconciliationRules(
  c: NativeAuthoringContext,
  current: readonly ReconciliationAliasIdentity[],
  previous: readonly ReconciliationAliasIdentity[],
  decisions: readonly NativeAuthoringAliasDecision[],
  readonlyResources: ReadonlySet<string>,
  path: string,
) {
  const rules: ReconciliationRule[] = [];
  const seen = new Set<string>();
  for (const [i, d] of decisions.entries()) {
    const at = path + '/' + i,
      n = reconciliationAlias(c, current, d.alias, at + '/alias')!,
      p = reconciliationAlias(c, previous, d.previous, at + '/previous')!;
    if (n.element.resource !== p.element.resource)
      reconciliationConflict(
        c,
        at,
        'Identity reconciliation cannot relocate an element between resource URIs.',
      );
    if (readonlyResources.has(p.element.resource))
      reconciliationConflict(
        c,
        at,
        'Pinned library projections are read-only identity targets.',
      );
    const key = JSON.stringify([n.element.resource, n.alias]);
    if (seen.has(key))
      reconciliationConflict(
        c,
        at,
        'The same qualified alias has more than one identity decision.',
      );
    seen.add(key);
    rules.push({ alias: n.alias, previous: p.alias, resource: n.element.resource });
  }
  return rules.sort((a, b) => b.alias.length - a.alias.length);
}
export function previousReconciliationAlias(
  c: NativeAuthoringContext,
  binding: ReconciliationAliasIdentity,
  previous: readonly ReconciliationAliasIdentity[],
  rules: readonly ReconciliationRule[],
) {
  const rule = rules.find(
      (r) =>
        r.resource === binding.element.resource &&
        (binding.alias === r.alias || binding.alias.startsWith(r.alias + '::')),
    ),
    name = rule ? rule.previous + binding.alias.slice(rule.alias.length) : binding.alias;
  return reconciliationAlias(
    c,
    previous,
    { alias: name, resource: binding.element.resource },
    binding.path,
    false,
  );
}
/** Match declared aliases and unique native backing roles;never use labels/scalar values. */
/**
 * Backing Elements follow the mapped composite owner and its actual role.
 * UML 2.5.1 §§7.2.3.1 and 7.8.6 define that ownership. Source origins
 * can disambiguate two backing records with otherwise similar properties.
 */
export class NativeAuthoringIdentityReconciliation {
  readonly mapped = new Map<string, UmlModelIdentity>();
  readonly used = new Set<string>();
  readonly oldEntries: Map<string, ReconciliationEntry>;
  readonly newEntries: Map<string, ReconciliationEntry>;
  readonly oldRoles = new Map<string, string>();
  readonly oldOwners: NativeOwnershipIndex;
  readonly newOwners: NativeOwnershipIndex;
  constructor(
    readonly c: NativeAuthoringContext,
    readonly oldModel: UmlModelDocument,
    readonly newModel: UmlModelDocument,
    readonly readonlyResources: ReadonlySet<string>,
    oldAliases: readonly NativeAuthoringBinding[],
    newAliases: readonly NativeAuthoringBinding[],
    readonly oldOrigins: readonly NativeAuthoringOrigin[],
    newOrigins: readonly NativeAuthoringOrigin[],
    rules: readonly ReconciliationRule[],
  ) {
    this.oldEntries = reconciliationElements(oldModel);
    this.newEntries = reconciliationElements(newModel);
    this.oldOwners = new NativeOwnershipIndex(oldModel);
    this.newOwners = new NativeOwnershipIndex(newModel);
    for (const b of oldAliases) {
      c.spend();
      const entry = this.oldEntries.get(reconciliationKey(b.element));
      if (!entry || entry.node.metaclass !== b.metaclass)
        reconciliationConflict(
          c,
          '/existing/aliases',
          'Existing alias metadata must match its actual native element and metaclass.',
        );
    }
    for (const origin of oldOrigins) {
      c.spend();
      if (
        origin.role !== 'stereotype-instance' &&
        !this.oldEntries.has(reconciliationKey(origin.element))
      )
        reconciliationConflict(
          c,
          '/existing/origins',
          'An existing native source origin points to a missing element.',
        );
      if (origin.role) {
        const key = reconciliationKey(origin.element),
          prior = this.oldRoles.get(key);
        if (prior && prior !== origin.role)
          reconciliationConflict(
            c,
            '/existing/origins',
            'Existing native backing-role metadata conflicts for one identity.',
          );
        this.oldRoles.set(key, origin.role);
      }
    }
    for (const b of newAliases) {
      if (readonlyResources.has(b.element.resource)) continue;
      const old = previousReconciliationAlias(c, b, oldAliases, rules);
      if (old) this.assign(b.element, old.element, b.path);
    }
    const pending = newOrigins.filter(
      (o) =>
        o.role !== 'stereotype-instance' &&
        !readonlyResources.has(o.element.resource) &&
        !this.mapped.has(reconciliationKey(o.element)),
    );
    for (let round = 0; pending.length && round <= newOrigins.length; round++) {
      let progress = false;
      for (let i = pending.length - 1; i >= 0; i--) {
        c.spend();
        const origin = pending[i]!,
          entry = this.newEntries.get(reconciliationKey(origin.element))!;
        if (!entry)
          reconciliationConflict(
            c,
            origin.path,
            'A generated source origin has no actual native element.',
          );
        const owner = this.newOwners.ownerOf(origin.element);
        if (!owner) {
          if (origin.role === 'root' && entry.node.metaclass === 'Model') {
            const candidates = [...this.oldEntries.values()].filter(
              (e) =>
                e.identity.resource === origin.element.resource &&
                e.node.metaclass === 'Model' &&
                !this.oldOwners.ownerOf(e.identity),
            );
            c.spend(this.oldEntries.size);
            if (candidates.length > 1)
              reconciliationConflict(
                c,
                origin.path,
                'More than one existing root Model requires an explicit alias decision.',
              );
            if (candidates[0]) this.assign(origin.element, candidates[0].identity, origin.path);
          }
          pending.splice(i, 1);
          progress = true;
          continue;
        }
        const mappedOwner = this.mapped.get(reconciliationKey(owner));
        if (!mappedOwner) {
          c.spend(pending.length);
          if (pending.some((o) => reconciliationKey(o.element) === reconciliationKey(owner)))
            continue;
          pending.splice(i, 1);
          progress = true;
          continue;
        }
        if (!origin.role) {
          pending.splice(i, 1);
          progress = true;
          continue;
        }
        let candidates = this.oldOwners
          .ownedElements(mappedOwner)
          .filter(
            (id) =>
              !this.used.has(reconciliationKey(id)) &&
              this.oldEntries.get(reconciliationKey(id))!.node.metaclass ===
                entry.node.metaclass,
          );
        c.spend(candidates.length + 1);
        const withRole = candidates.filter(
          (id) => this.oldRoles.get(reconciliationKey(id)) === origin.role,
        );
        if (withRole.length) candidates = withRole;
        else {
          const fields = this.ownerFields(owner, origin.element);
          candidates = candidates.filter((id) =>
            fields.every((field) =>
              this.references(this.oldEntries.get(reconciliationKey(mappedOwner))!, field).some(
                (x) => reconciliationKey(x) === reconciliationKey(id),
              ),
            ),
          );
        }
        if (candidates.length > 1) {
          const facts = Object.entries(entry.node.properties).filter(
            ([field, atoms]) =>
              !c.catalog.property(entry.node.metaclass, field).composite &&
              atoms.some((a) => a && typeof a === 'object' && 'ref' in a),
          );
          if (facts.length)
            candidates = candidates.filter((id) =>
              facts.every(([field]) => {
                c.spend();
                const a = this.references(entry, field)
                    .map((x) => reconciliationKey(this.target(x)))
                    .sort(),
                  b = this.references(this.oldEntries.get(reconciliationKey(id))!, field)
                    .map(reconciliationKey)
                    .sort();
                return JSON.stringify(a) === JSON.stringify(b);
              }),
            );
        }
        if (candidates.length > 1)
          reconciliationConflict(
            c,
            origin.path,
            'Native backing roles remain ambiguous;provide unambiguous existing alias/origin metadata.',
          );
        if (candidates[0]) this.assign(origin.element, candidates[0], origin.path);
        pending.splice(i, 1);
        progress = true;
      }
      if (!progress)
        reconciliationConflict(
          c,
          '/existing/origins',
          'Backing ownership could not be matched without guessing.',
        );
    }
    const actual = new Set<string>();
    for (const entry of this.newEntries.values()) {
      if (readonlyResources.has(entry.identity.resource)) continue;
      c.spend();
      const target = this.target(entry.identity),
        key = reconciliationKey(target);
      if (actual.has(key))
        reconciliationConflict(
          c,
          '/bindings',
          'Two generated native records select the same reconciled identity.',
        );
      actual.add(key);
      if (!this.mapped.has(reconciliationKey(entry.identity)) && this.oldEntries.has(key))
        reconciliationConflict(
          c,
          '/bindings',
          'A new declaration collides with an unassigned existing identity;make its alias decision explicit.',
        );
    }
  }
  assign(from: UmlModelIdentity, to: UmlModelIdentity, path: string) {
    this.c.spend();
    const a = this.newEntries.get(reconciliationKey(from)),
      b = this.oldEntries.get(reconciliationKey(to));
    if (!a || !b || a.node.metaclass !== b.node.metaclass)
      reconciliationConflict(
        this.c,
        path,
        'An identity decision must preserve the actual native metaclass.',
      );
    if (from.resource !== to.resource || this.readonlyResources.has(to.resource))
      reconciliationConflict(
        this.c,
        path,
        'Resource relocation and pinned library identity mutation are outside reconciliation.',
      );
    const prior = this.mapped.get(reconciliationKey(from));
    if (prior && reconciliationKey(prior) !== reconciliationKey(to))
      reconciliationConflict(
        this.c,
        path,
        'The same generated identity has conflicting targets.',
      );
    if (!prior && this.used.has(reconciliationKey(to)))
      reconciliationConflict(
        this.c,
        path,
        'Multiple declarations cannot reuse one existing identity.',
      );
    this.mapped.set(reconciliationKey(from), to);
    this.used.add(reconciliationKey(to));
  }
  target(id: UmlModelIdentity) {
    return this.mapped.get(reconciliationKey(id)) ?? id;
  }
  references(entry: ReconciliationEntry, field: string) {
    return (entry.node.properties[field] ?? []).flatMap((atom) =>
      atom && typeof atom === 'object' && 'ref' in atom
        ? [{ resource: atom.resource ?? entry.identity.resource, ref: atom.ref }]
        : [],
    );
  }
  ownerFields(owner: UmlModelIdentity, child: UmlModelIdentity) {
    const entry = this.newEntries.get(reconciliationKey(owner))!;
    return Object.keys(entry.node.properties).filter(
      (field) =>
        this.c.catalog.property(entry.node.metaclass, field).composite &&
        this.references(entry, field).some(
          (x) => reconciliationKey(x) === reconciliationKey(child),
        ),
    );
  }
}
