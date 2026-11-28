import { NativeAuthoringContext } from './native-authoring-context.js';
import { authorNativeStructuralDeclarations } from './native-authoring-structural.js';
import type { NativeAuthoringBinding } from './native-authoring-types.js';
import type { UmlModelResource } from './resources.js';
export interface AuthoringResourceInput {
  readonly resource: string;
  readonly name?: string;
  readonly modelAlias?: string;
  readonly declarations: readonly unknown[];
}
/** Collect every native declaration before resolving qualified references. */
export function authorNativeResources(
  c: NativeAuthoringContext,
  roots: readonly AuthoringResourceInput[],
  multiple: boolean,
  primitiveTypes: boolean | undefined,
): UmlModelResource[] {
  const contexts: NativeAuthoringContext[] = [],
    seen = new Set<string>();
  for (const [i, s] of roots.entries()) {
    const prefix = multiple ? '/resources/' + i : '';
    if (seen.has(s.resource))
      c.fail(
        'invalid-model',
        'native-authoring-resource-duplicate',
        prefix + '/resource',
        'Each authored resource URI must be unique.',
      );
    seen.add(s.resource);
    const local = i === 0 ? c : new NativeAuthoringContext(c.options, c.budget);
    contexts.push(local);
    local.resource = s.resource;
    if (i === 0 && primitiveTypes) local.primitives();
    const root = local.node('n_root', 'Model', prefix + '/resource', undefined, 'root');
    if (s.name !== undefined) root.properties.name = [s.name];
    if (s.modelAlias !== undefined) {
      local.spend(s.modelAlias.length + 1);
      const binding = {
        alias: s.modelAlias,
        element: { resource: s.resource, ref: root.id },
        metaclass: 'Model',
        path: prefix + '/modelAlias',
      };
      local.aliases.push(binding);
      local.symbols.set(s.modelAlias, [...(local.symbols.get(s.modelAlias) ?? []), binding]);
    }
    authorNativeStructuralDeclarations(
      local,
      s.declarations,
      root,
      [],
      prefix + '/declarations',
    );
  }
  if (multiple) {
    const aliases: NativeAuthoringBinding[] = [],
      keys = new Set<string>(),
      symbols = new Map<string, NativeAuthoringBinding[]>();
    for (const local of contexts)
      for (const binding of local.aliases) {
        c.spend();
        const key = JSON.stringify([
          binding.alias,
          binding.element.resource,
          binding.element.ref,
        ]);
        if (keys.has(key)) continue;
        keys.add(key);
        aliases.push(binding);
        symbols.set(binding.alias, [...(symbols.get(binding.alias) ?? []), binding]);
      }
    for (const local of contexts) {
      local.symbols.clear();
      for (const [alias, bindings] of symbols) local.symbols.set(alias, bindings);
    }
    c.aliases.splice(0, c.aliases.length, ...aliases);
  }
  for (const local of contexts) for (const resolve of local.pending) resolve();
  const libraries = new Map<string, UmlModelResource>();
  for (const local of contexts)
    for (const library of local.libraries) {
      const prior = libraries.get(library.uri);
      if (prior && JSON.stringify(prior) !== JSON.stringify(library))
        c.fail(
          'invalid-model',
          'native-authoring-library-conflict',
          '/resources',
          'Shared library URIs must identify the same pinned native resource.',
        );
      if (!prior) libraries.set(library.uri, library);
    }
  for (const local of contexts.slice(1)) {
    c.origins.push(...local.origins);
    c.profileApplications.push(...local.profileApplications);
    c.expandedProfiles ||= local.expandedProfiles;
  }
  return [
    ...contexts.map((local) => ({ uri: local.resource, elements: local.nodes })),
    ...libraries.values(),
  ];
}
