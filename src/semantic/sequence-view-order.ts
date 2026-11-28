import type {
  NativeInteractionDescription,
  NativeInteractionOrderFact,
} from './native-interaction.js';
import type { UmlInteractionViewData } from './interaction-view-data.js';
import type { UmlModelIdentity } from './ownership.js';
import type { SemanticDiagnosticCategory } from './resources.js';
import { interactionKey as key } from './native-interaction-context.js';
export interface NativeSequenceScopeFact {
  readonly scope: UmlModelIdentity;
  readonly before: UmlModelIdentity;
  readonly after: UmlModelIdentity;
  readonly reason:
    | 'weak-covered-fragments'
    | NativeInteractionOrderFact['reason']
    | 'execution-boundary';
  readonly lifeline?: UmlModelIdentity;
  readonly basis?: UmlModelIdentity;
}
export interface NativeSequenceScopeOrder {
  readonly scope: UmlModelIdentity;
  readonly nativeFragmentOrder: readonly UmlModelIdentity[];
  readonly displayFragmentOrder: readonly UmlModelIdentity[];
  readonly basis: 'explicit-view' | 'native-unique';
  readonly facts: readonly NativeSequenceScopeFact[];
}
export interface NativeSequenceOrderAccess {
  spend(amount?: number): void;
  fail(
    id: UmlModelIdentity,
    code: string,
    message: string,
    category?: SemanticDiagnosticCategory,
  ): never;
}
/**
 * Keep the selected weak-sequencing facts from UML 2.5.1 §17.6.3.11
 * separate from the view's linearization of the Interaction and its Operands.
 */
export function nativeSequenceScopeOrders(
  d: NativeInteractionDescription,
  data: UmlInteractionViewData | undefined,
  a: NativeSequenceOrderAccess,
): readonly NativeSequenceScopeOrder[] {
  const fragments = new Map(d.fragments.map((f) => [key(f.element), f])),
    scopes = new Map(d.scopes.map((s) => [key(s.element), s])),
    authored = new Map<string, readonly UmlModelIdentity[]>();
  for (const row of data?.linearizations ?? []) {
    a.spend(row.fragments.length + 1);
    if (!scopes.has(key(row.scope)))
      a.fail(
        row.scope,
        'native-sequence-linearization-scope',
        'A linearization must select an actual Interaction/Operand scope.',
      );
    if (authored.has(key(row.scope)))
      a.fail(
        row.scope,
        'native-sequence-linearization-duplicate',
        'A scope has more than one authored linearization.',
      );
    authored.set(key(row.scope), row.fragments);
  }
  const unit = (
    scope: UmlModelIdentity,
    id: UmlModelIdentity,
  ): UmlModelIdentity | undefined => {
    let current: UmlModelIdentity | undefined = id;
    for (let i = 0; current && i <= 40; i++) {
      a.spend();
      const f = fragments.get(key(current));
      if (!f) return;
      if (key(f.owner) === key(scope)) return current;
      current = f.owner;
    }
    return;
  };
  const sourceFacts = [...d.orderFacts];
  for (const f of d.fragments)
    if (f.start && f.finish && key(f.start) !== key(f.finish))
      sourceFacts.push({
        before: f.start,
        after: f.finish,
        reason: 'message-send-receive',
        scope: f.owner,
        basis: f.element,
      });
  const results: NativeSequenceScopeOrder[] = [];
  for (const s of d.scopes) {
    a.spend();
    const facts: NativeSequenceScopeFact[] = [],
      last = new Map<string, UmlModelIdentity>();
    for (const id of s.fragments)
      for (const life of fragments.get(key(id))!.covered) {
        a.spend();
        const previous = last.get(key(life));
        if (previous)
          facts.push({
            scope: s.element,
            before: previous,
            after: id,
            reason: 'weak-covered-fragments',
            lifeline: life,
          });
        last.set(key(life), id);
      }
    for (const fact of sourceFacts) {
      a.spend();
      const before = unit(s.element, fact.before),
        after = unit(s.element, fact.after);
      if (before && after && key(before) !== key(after)) {
        const execution = fact.basis && fragments.get(key(fact.basis))?.start;
        facts.push({
          scope: s.element,
          before,
          after,
          reason: execution ? 'execution-boundary' : fact.reason,
          ...(fact.basis ? { basis: fact.basis } : {}),
        });
      }
    }
    const ids = s.fragments.map(key),
      successors = new Map(ids.map((id) => [id, new Set<string>()])),
      indegree = new Map(ids.map((id) => [id, 0]));
    for (const f of facts) {
      a.spend();
      const from = key(f.before),
        to = key(f.after);
      if (!successors.get(from)!.has(to)) {
        successors.get(from)!.add(to);
        indegree.set(to, indegree.get(to)! + 1);
      }
    }
    const ready = ids.filter(id => indegree.get(id) === 0);
    let ambiguous = false;
    const topological: string[] = [];
    let cursor = 0;
    while (cursor < ready.length) {
      a.spend();
      // More than one ready fragment admits multiple legal drawing orders.
      // Require the author to select an order so IDs cannot break this tie.
      if (ready.length - cursor > 1) ambiguous = true;
      const id = ready[cursor++]!;
      topological.push(id);
      for (const to of successors.get(id)!) {
        a.spend();
        indegree.set(to, indegree.get(to)! - 1);
        if (indegree.get(to) === 0) ready.push(to);
      }
    }
    if (topological.length !== ids.length)
      a.fail(
        s.element,
        'native-sequence-order-cycle',
        'Selected native weak-scope/Message/Execution/GeneralOrdering facts contain a cycle.',
      );
    const chosen = authored.get(key(s.element));
    if (chosen) {
      const selected = chosen.map(key),
        set = new Set(selected);
      if (
        selected.length !== ids.length ||
        set.size !== ids.length ||
        ids.some((id) => {
          a.spend();
          return !set.has(id);
        })
      )
        a.fail(
          s.element,
          'native-sequence-linearization-permutation',
          'The authored linearization must contain every actual direct fragment exactly once.',
        );
      const ranks = new Map(selected.map((id, i) => [id, i]));
      for (const f of facts) {
        a.spend();
        if (ranks.get(key(f.before))! >= ranks.get(key(f.after))!)
          a.fail(
            s.element,
            'native-sequence-linearization-conflict',
            'The view linearization contradicts a native Lifeline,Message,Execution or GeneralOrdering fact.',
          );
      }
    } else if (ambiguous)
      a.fail(
        s.element,
        'native-sequence-linearization-required',
        'Native order is partial;provide an explicit full fragment linearization for this scope.',
        'inconclusive',
      );
    const nativeByKey = new Map(s.fragments.map((id) => [key(id), id]));
    results.push({
      scope: s.element,
      nativeFragmentOrder: s.fragments,
      displayFragmentOrder: chosen ?? topological.map((id) => nativeByKey.get(id)!),
      basis: chosen ? 'explicit-view' : 'native-unique',
      facts,
    });
  }
  // Compose visible operand bands to check explicit cross-scope facts.
  const orders = new Map(results.map((r) => [key(r.scope), r])),
    rank = new Map<string, number>();
  let at = 0;
  const walk = (scope: UmlModelIdentity, depth: number) => {
    if (depth > 20)
      a.fail(
        scope,
        'native-sequence-order-depth',
        'The native Sequence view exceeds20nested scopes.',
        'inconclusive',
      );
    for (const id of orders.get(key(scope))!.displayFragmentOrder) {
      a.spend();
      rank.set(key(id), at++);
      const f = fragments.get(key(id))!;
      for (const operand of f.operands ?? []) walk(operand, depth + 1);
    }
  };
  walk(d.interaction, 0);
  for (const f of sourceFacts) {
    a.spend();
    if (rank.get(key(f.before))! > rank.get(key(f.after))!)
      a.fail(
        f.basis ?? f.before,
        'native-sequence-linearization-conflict',
        'The composed display order contradicts an explicit native occurrence boundary/order.',
      );
  }
  return results;
}
