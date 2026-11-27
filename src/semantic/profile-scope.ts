import type { NativeProfileInfo, NativeStereotypeDefinition } from './profiles.js';
import type { UmlProfileIdentity } from './resources.js';

const key = (id: UmlProfileIdentity) => JSON.stringify([id.resource, id.ref]);
export const profileScopeKey = (pkg: UmlProfileIdentity, profile: UmlProfileIdentity) =>
  JSON.stringify([key(pkg), key(profile)]);

interface ScopeHost {
  readonly ownerOf: (id: UmlProfileIdentity) => UmlProfileIdentity | undefined;
  readonly isPackage: (id: UmlProfileIdentity) => boolean;
  readonly spend: (id: UmlProfileIdentity) => void;
  readonly ancestors: boolean;
}

/** Select the nearest Package scope on the actual ownership chain. */
export function nativeProfileScope<T>(
  base: UmlProfileIdentity,
  profile: UmlProfileIdentity,
  scopes: ReadonlyMap<string, T>,
  host: ScopeHost,
): T | undefined {
  let owner = host.ownerOf(base);
  while (owner) {
    host.spend(owner);
    if (host.isPackage(owner)) {
      const application = scopes.get(profileScopeKey(owner, profile));
      if (application !== undefined) return application;
      if (!host.ancestors) return undefined;
    }
    owner = host.ownerOf(owner);
  }
  return undefined;
}

export interface ProfileScopeApplication {
  readonly identity: UmlProfileIdentity;
  readonly package: UmlProfileIdentity;
  readonly profile: NativeProfileInfo<boolean>;
}

/** Expanded scope uses declared members and the native application in UML 2.5.1 §12.3.3.3. */
export function expandedProfileApplicationScopes<T extends ProfileScopeApplication>(
  applications: readonly T[],
  definitions: readonly NativeProfileInfo<boolean>[],
  spend: (id: UmlProfileIdentity) => void,
) {
  const stereotypes = new Map<string, NativeStereotypeDefinition<boolean>>();
  const publicMembers = new Map<string, readonly NativeStereotypeDefinition<boolean>[]>();
  for (const profile of definitions) {
    const privateMembers = new Set(
      profile.importScope?.members.filter((m) => m.visibility === 'private').map((m) => key(m.identity)),
    );
    publicMembers.set(
      key(profile.identity),
      profile.stereotypes.filter((definition) => {
        spend(definition.identity);
        stereotypes.set(key(definition.identity), definition);
        return !privateMembers.has(key(definition.identity));
      }),
    );
  }
  const local = new Map<string, T[]>();
  const inherited = new Map<string, T[]>();
  const byApplication = new Map<string, readonly NativeStereotypeDefinition<boolean>[]>();
  for (const application of applications) {
    const actual = key(application.profile.identity);
    const candidates = new Map<string, NativeStereotypeDefinition<boolean>>();
    const add = (definition: NativeStereotypeDefinition<boolean>, direct: boolean) => {
      spend(definition.identity);
      const id = key(definition.identity);
      if (candidates.has(id)) return;
      candidates.set(id, definition);
      const k = profileScopeKey(application.package, definition.identity);
      const scopes = direct ? local : inherited;
      const matches = scopes.get(k) ?? [];
      matches.push(application);
      scopes.set(k, matches);
    };
    for (const definition of publicMembers.get(actual)!) add(definition, true);
    for (const profile of application.profile.importScope?.coappliedProfiles ?? []) {
      spend(profile);
      for (const definition of publicMembers.get(key(profile))!) {
        add(definition, false);
      }
    }
    for (const member of application.profile.importScope?.members ?? []) {
      spend(member.identity);
      if (member.visibility === 'public') add(stereotypes.get(key(member.identity))!, false);
    }
    byApplication.set(key(application.identity), [...candidates.values()]);
  }
  const scopes = new Map([...inherited, ...local]);
  return {
    candidates: (base: UmlProfileIdentity, stereotype: UmlProfileIdentity, host: ScopeHost) =>
      nativeProfileScope(base, stereotype, scopes, host) ?? [],
    stereotypes: (application: UmlProfileIdentity) => byApplication.get(key(application)) ?? [],
  };
}
