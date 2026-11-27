import { nativeDefault } from './defaults.js';
import type { UmlMetamodelCatalog } from './catalog.js';
import type { UmlModelIdentity } from './ownership.js';
import type { UmlModelElement } from './resources.js';

const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);

interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
}

export interface NativeProfileScopeMember {
  readonly identity: UmlModelIdentity;
  readonly name: string;
  readonly visibility: 'public' | 'private';
}

interface Member extends NativeProfileScopeMember {
  readonly kind: 'Stereotype' | 'Profile';
}

interface Edge<N> {
  readonly declaration: N;
  readonly target: N;
  readonly exported?: boolean;
  readonly coapply?: boolean;
  readonly field: 'packagedElement' | 'importedPackage' | 'importedElement';
}

interface Scope<N> {
  readonly members: readonly Member[];
  readonly profiles: ReadonlyMap<string, UmlModelIdentity>;
  readonly dependencies: ReadonlyMap<string, N>;
}

/** Project the declared expanded Profile scope from nested Profiles and explicit imports.
 * UML 2.5.1 §7.4.3.3 defines import alias and visibility semantics.
 * Qualified nested Profile selection belongs to the versioned Profile carrier. */
export function expandedProfileImports<N extends Node>(
  profiles: readonly N[],
  host: {
    readonly catalog: UmlMetamodelCatalog;
    readonly refs: (node: N, property: string) => readonly N[];
    readonly children: (node: N) => readonly N[];
    readonly owner: (node: N) => N | undefined;
    readonly spend: (id: UmlModelIdentity) => void;
    readonly libraryResources: ReadonlySet<string>;
    readonly cycle: (edge: Edge<N>) => never;
  },
) {
  const defaults = new Map<string, boolean>();
  const isPublic = (node: N) => {
    const stored = node.element.properties.visibility?.[0];
    if (stored !== undefined) return stored === 'public';
    const kind = node.element.metaclass;
    if (!defaults.has(kind)) {
      defaults.set(kind, nativeDefault(host.catalog.property(kind, 'visibility'), host.catalog) === 'public');
    }
    return defaults.get(kind)!;
  };
  const member = (target: N, exported: boolean, alias?: string): Member | undefined => {
    const kind = target.element.metaclass;
    if (kind !== 'Profile' && (kind !== 'Stereotype' || host.owner(target)?.element.metaclass !== 'Profile'))
      return;
    const name = alias || target.element.properties.name?.[0];
    if (typeof name !== 'string' || !name) return;
    return { identity: target.identity, name, kind, visibility: exported ? 'public' : 'private' };
  };
  const frame = (node: N) => {
    const children = host.children(node);
    const nested: Edge<N>[] = children
      .filter((child) => child.element.metaclass === 'Profile')
      .map((target) => ({ declaration: node, target, coapply: true, field: 'packagedElement' }));
    const packages: Edge<N>[] = host.refs(node, 'packageImport').flatMap((declaration) =>
      host
        .refs(declaration, 'importedPackage')
        .filter((target) => !host.libraryResources.has(target.identity.resource))
        .map((target) => ({
          declaration,
          target,
          coapply: true,
          exported: isPublic(declaration),
          field: 'importedPackage' as const,
        })),
    );
    const elements = host.refs(node, 'elementImport').flatMap((declaration) =>
      host
        .refs(declaration, 'importedElement')
        .filter(
          (target) =>
            (target.element.metaclass === 'Profile' || target.element.metaclass === 'Stereotype') &&
            isPublic(target),
        )
        .map((target) => ({
          target,
          declaration,
          row: member(
            target,
            isPublic(declaration),
            declaration.element.properties.alias?.[0] as string | undefined,
          ),
        })),
    );
    const importedProfiles: Edge<N>[] = elements.flatMap(({ target, declaration, row }) => {
      if (!row) return [];
      const profile = row.kind === 'Profile';
      return [
        {
          declaration,
          target: profile ? target : host.owner(target)!,
          coapply: profile,
          field: 'importedElement' as const,
        },
      ];
    });
    return {
      node,
      children,
      packages,
      elements,
      edges: [...nested, ...packages, ...importedProfiles],
      next: 0,
    };
  };
  const settled = new Map<string, Scope<N>>();
  for (const profile of profiles) {
    const identity = key(profile.identity);
    if (settled.has(identity)) continue;
    const pending = [frame(profile)],
      active = new Set([identity]);
    while (pending.length) {
      const current = pending.at(-1)!;
      const edge = current.edges[current.next++];
      if (edge) {
        host.spend(edge.declaration.identity);
        const next = key(edge.target.identity);
        if (active.has(next)) host.cycle(edge);
        if (!settled.has(next)) {
          active.add(next);
          pending.push(frame(edge.target));
        }
        continue;
      }
      const members = new Map<string, Member>();
      const add = (row: Member | undefined) => {
        if (!row) return;
        host.spend(row.identity);
        const id = JSON.stringify([key(row.identity), row.name]);
        if (!members.has(id) || row.visibility === 'public') members.set(id, row);
      };
      for (const child of current.children) {
        if (child.element.metaclass === 'Profile' || child.element.metaclass === 'Stereotype') {
          add(member(child, isPublic(child)));
        }
      }
      const explicit = new Set<string>();
      for (const { row, target } of current.elements) {
        if (row) explicit.add(key(target.identity));
        add(row);
      }
      for (const { target, exported } of current.packages) {
        for (const row of settled.get(key(target.identity))!.members) {
          host.spend(row.identity);
          if (row.visibility === 'public' && !explicit.has(key(row.identity))) {
            add({ ...row, visibility: exported ? 'public' : 'private' });
          }
        }
      }
      const included = new Map<string, UmlModelIdentity>();
      const dependencies = new Map<string, N>();
      const include = (id: UmlModelIdentity) => {
        host.spend(id);
        included.set(key(id), id);
      };
      for (const { target, coapply } of current.edges) {
        const id = key(target.identity),
          scope = settled.get(id)!;
        dependencies.set(id, target);
        for (const [related, node] of scope.dependencies) {
          host.spend(node.identity);
          dependencies.set(related, node);
        }
        if (!coapply) continue;
        if (target.element.metaclass === 'Profile') {
          include(target.identity);
          for (const nested of scope.profiles.values()) include(nested);
        } else {
          for (const row of scope.members) {
            if (row.kind === 'Profile' && row.visibility === 'public') {
              include(row.identity);
              for (const nested of settled.get(key(row.identity))!.profiles.values()) include(nested);
            }
          }
        }
      }
      const id = key(current.node.identity);
      settled.set(id, { members: [...members.values()], profiles: included, dependencies });
      active.delete(id);
      pending.pop();
    }
  }
  return settled;
}
