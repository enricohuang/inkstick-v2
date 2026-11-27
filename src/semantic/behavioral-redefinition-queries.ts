/** Native state-machine queries over semantic membership/ownership only. */
export interface BehavioralRedefinitionGraph {
  is(id: string, type: string): boolean;
  exact(id: string, type: string): boolean;
  refs(id: string, field: string): readonly string[];
  scalar(id: string, field: string): unknown;
  ancestors(id: string): readonly string[];
  spend(id: string): void;
  issue(code: string, id: string, related: readonly string[], unsupported?: boolean): Error;
}
export type BehavioralRedefinitionEdition = '2.5' | '2.5.1';
const one = (id: string, field: string, g: BehavioralRedefinitionGraph): string | undefined => {
  g.spend(id);
  const values = g.refs(id, field);
  if (values.length > 1) throw g.issue('behavioral-query-single-valued-reference', id, values);
  return values[0];
};
const required = (id: string, field: string, g: BehavioralRedefinitionGraph): string => {
  const value = one(id, field, g);
  if (value === undefined) throw g.issue('behavioral-query-null-receiver', id, []);
  return value;
};
export function nativeContainingStateMachine(
  start: string,
  g: BehavioralRedefinitionGraph,
): string | undefined {
  const active = new Set<string>();
  const visit = (id: string): string | undefined => {
    g.spend(id);
    if (active.has(id)) throw g.issue('behavioral-query-containment-cycle', id, [start]);
    active.add(id);
    if (g.is(id, 'Region')) {
      const machine = one(id, 'stateMachine', g);
      return machine ?? visit(required(id, 'state', g));
    }
    if (g.is(id, 'State') || g.is(id, 'Transition')) return visit(required(id, 'container', g));
    if (g.is(id, 'Vertex')) {
      const container = one(id, 'container', g);
      if (container !== undefined) return visit(container);
      if (g.is(id, 'Pseudostate') && ['entryPoint', 'exitPoint'].includes(String(g.scalar(id, 'kind'))))
        return one(id, 'stateMachine', g);
      if (g.is(id, 'ConnectionPointReference')) return visit(required(id, 'state', g));
      return undefined;
    }
    throw g.issue('behavioral-containing-machine-type', id, []);
  };
  return visit(start);
}
export function nativeStateRedefinitionContext(
  id: string,
  version: BehavioralRedefinitionEdition,
  g: BehavioralRedefinitionGraph,
): readonly string[] {
  const machine = nativeContainingStateMachine(id, g);
  if (machine === undefined) return [];
  if (version === '2.5.1') return [machine];
  const context = one(machine, 'context', g);
  return context === undefined || g.refs(machine, 'general').length > 0 ? [machine] : [context];
}
export function nativeBehavioralContext(
  owner: string,
  id: string,
  redefined: string,
  version: BehavioralRedefinitionEdition,
  g: BehavioralRedefinitionGraph,
): boolean | undefined {
  g.spend(id);
  if (owner === 'StateMachine') {
    if (!g.is(redefined, 'StateMachine')) return false;
    const context = one(id, 'context', g),
      parent = one(redefined, 'context', g);
    if (version === '2.5') {
      if (context === undefined || parent === undefined)
        throw g.issue('behavioral-machine-context-null-cast', id, [redefined]);
      return g.refs(context, 'redefinedClassifier').includes(parent);
    }
    return context === undefined
      ? parent === undefined && g.ancestors(id).includes(redefined)
      : parent !== undefined && g.ancestors(context).includes(parent);
  }
  if (owner === 'Region') {
    if (!g.is(redefined, 'Region')) return false;
    const machine = one(id, 'stateMachine', g);
    if (machine !== undefined)
      return g.refs(machine, 'extendedStateMachine').some((parent) => {
        g.spend(parent);
        return g.refs(parent, 'region').includes(redefined);
      });
    const state = required(id, 'state', g);
    if (version === '2.5.1') throw g.issue('behavioral-region-state-feature-unavailable', id, [state], true);
    return g.refs(state, 'redefinedState').some((parent) => {
      g.spend(parent);
      return g.refs(parent, 'region').includes(redefined);
    });
  }
  if (owner === 'State' && version === '2.5') {
    if (!g.is(redefined, 'State')) return false;
    const container = required(id, 'container', g);
    return g.refs(container, 'redefinedElement').some((region) => {
      g.spend(region);
      if (!g.is(region, 'Region')) throw g.issue('behavioral-state-region-cast', id, [region]);
      return g.refs(region, 'subvertex').includes(redefined);
    });
  }
  return undefined;
}
export function nativeBehavioralConsistency(
  owner: string,
  redefined: string,
  redefining: string,
  version: BehavioralRedefinitionEdition,
  g: BehavioralRedefinitionGraph,
): boolean | undefined {
  g.spend(redefined);
  if (owner === 'StateMachine' || owner === 'Region') return true;
  if (owner === 'State') {
    if (version === '2.5') return true;
    if (!g.exact(redefining, 'State')) return false;
    const submachine = one(redefined, 'submachine', g);
    if (submachine === undefined) return true;
    const replacement = one(redefining, 'submachine', g);
    return replacement !== undefined && g.refs(replacement, 'extendedStateMachine').includes(submachine);
  }
  if (version === '2.5.1' && owner === 'ConnectionPointReference')
    return g.is(redefining, 'ConnectionPointReference');
  if (version === '2.5.1' && owner === 'Pseudostate')
    return g.is(redefining, 'Pseudostate') && g.scalar(redefining, 'kind') === g.scalar(redefined, 'kind');
  if (owner === 'Transition') {
    if (version === '2.5') return true;
    throw g.issue('behavioral-transition-source-feature-unavailable', redefined, [redefining], true);
  }
  if (owner === 'Vertex' && version === '2.5.1')
    throw g.issue('behavioral-vertex-unbound-source-parameter', redefined, [redefining], true);
  return undefined;
}
