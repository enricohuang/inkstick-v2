import { getUmlMetamodelCatalog } from './catalog.js';
import type { NativeOwnershipIndex } from './ownership.js';
import type {
  NativeProfileApplicationInfo,
  NativeStereotypeApplicationInfo,
} from './profile-applications.js';
import { nativeStereotypeExtensions } from './profiles.js';
import type { expandedProfileApplicationScopes } from './profile-scope.js';
import type { SemanticDiagnostic, UmlModelDocument, UmlProfileIdentity } from './resources.js';

const key = (id: UmlProfileIdentity) => JSON.stringify([id.resource, id.ref]);
export interface NativeRequiredProfileCompletion {
  readonly scope: 'explicit-containing-Package' | 'explicit-nearest-or-ancestor-Package';
  readonly requiredBindings: number;
  readonly missingRequiredBindings: number;
}

/** Check required applications through the Extension roles in UML 2.5.1 §12.3.3.6. */
export function requiredProfileApplications(
  document: UmlModelDocument,
  applications: readonly NativeProfileApplicationInfo[],
  instances: readonly NativeStereotypeApplicationInfo[],
  ownership: NativeOwnershipIndex,
  spend: (id: UmlProfileIdentity) => void,
  expandedScopes?: ReturnType<typeof expandedProfileApplicationScopes<NativeProfileApplicationInfo>>,
): { completion: NativeRequiredProfileCompletion; diagnostics: SemanticDiagnostic[] } {
  const catalog = getUmlMetamodelCatalog(document.umlVersion),
    diagnostics: SemanticDiagnostic[] = [],
    nodes = document.resources.flatMap((r, ri) =>
      r.elements.map((element, ei) => ({
        identity: { resource: r.uri, ref: element.id },
        element,
        path: `/resources/${ri}/elements/${ei}`,
      })),
    ),
    byIdentity = new Map(nodes.map((n) => [key(n.identity), n])),
    packages = new Map<string, UmlProfileIdentity | undefined>(),
    byBase = new Map<string, NativeStereotypeApplicationInfo[]>(),
    checked = new Set<string>(),
    scopeHost = {
      ownerOf: (id: UmlProfileIdentity) => ownership.ownerOf(id),
      isPackage: (id: UmlProfileIdentity) =>
        catalog.isSubtypeOf(byIdentity.get(key(id))!.element.metaclass, 'Package'),
      spend,
      ancestors: true,
    };
  let requiredBindings = 0;
  for (const i of instances) {
    spend({ resource: i.instance.resource, ref: i.instance.id });
    const k = key(i.instance.base);
    const group = byBase.get(k) ?? [];
    group.push(i);
    byBase.set(k, group);
  }
  const containingPackage = (id: UmlProfileIdentity) => {
    const k = key(id);
    if (packages.has(k)) return packages.get(k);
    let owner = ownership.ownerOf(id);
    while (owner) {
      spend(owner);
      if (catalog.isSubtypeOf(byIdentity.get(key(owner))!.element.metaclass, 'Package')) break;
      owner = ownership.ownerOf(owner);
    }
    packages.set(k, owner);
    return owner;
  };
  for (const application of applications) {
    spend(application.identity);
    type Binding = ReturnType<typeof nativeStereotypeExtensions>[number];
    const required = new Map<string, { binding: Binding; scopes: UmlProfileIdentity[] }>();
    for (const stereotype of expandedScopes?.stereotypes(application.identity) ??
      application.profile.stereotypes) {
      for (const binding of nativeStereotypeExtensions(stereotype)) {
        spend(binding.extension);
        if (!binding.required) continue;
        const identity = key(binding.extension);
        const group = required.get(identity) ?? { binding, scopes: [] };
        group.scopes.push(stereotype.identity);
        required.set(identity, group);
      }
    }
    if (!required.size) continue;
    for (const n of nodes) {
      spend(n.identity);
      if (!expandedScopes) {
        const pkg = containingPackage(n.identity);
        if (!pkg || key(pkg) !== key(application.package)) continue;
      }
      for (const { binding, scopes } of required.values()) {
        spend(binding.extension);
        if (!catalog.isSubtypeOf(n.element.metaclass, binding.target)) continue;
        if (
          expandedScopes &&
          !scopes.some((stereotype) =>
            expandedScopes
              .candidates(n.identity, stereotype, scopeHost)
              .some((candidate) => key(candidate.identity) === key(application.identity)),
          )
        )
          continue;
        const check = JSON.stringify([key(n.identity), key(binding.extension)]);
        if (checked.has(check)) continue;
        checked.add(check);
        requiredBindings++;
        const candidates = byBase.get(key(n.identity)) ?? [];
        const found = candidates.some((i) => {
          spend({ resource: i.instance.resource, ref: i.instance.id });
          const definition = i.definition,
            types = [
              definition.identity,
              ...('inheritance' in definition ? definition.inheritance.ancestors : []),
            ];
          for (const t of types) spend(t);
          return (
            types.some((t) => key(t) === key(binding.declaringStereotype)) &&
            i.instance.baseProperties?.some((p) => key(p) === key(binding.baseProperty))
          );
        });
        if (!found)
          diagnostics.push({
            severity: 'error',
            category: 'invalid-model',
            code: 'required-stereotype-application-missing',
            path: n.path,
            resourceUri: n.identity.resource,
            elementId: n.identity.ref,
            relatedElements: [
              application.identity,
              binding.extension,
              binding.declaringStereotype,
              binding.baseProperty,
            ],
            message:
              'Complete profile application requires a concrete Stereotype or subclass instance through this required Extension base Property.',
            hint: 'Create or repair the actual required application in the same atomic edit before selecting complete publication;partial construction remains separate.',
          });
      }
    }
  }
  return {
    completion: {
      scope:
        document.profileData?.version === 2
          ? 'explicit-nearest-or-ancestor-Package'
          : 'explicit-containing-Package',
      requiredBindings,
      missingRequiredBindings: diagnostics.length,
    },
    diagnostics,
  };
}
