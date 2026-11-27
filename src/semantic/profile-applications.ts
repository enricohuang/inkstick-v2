import { nativeIndexWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import {
  NativeProfileIndex,
  nativeProfileDefinitions,
  nativeStereotypeExtensions,
  nativeStereotypeBaseProperties,
  type NativeProfileInfo,
  type NativeStereotypeDefinition,
} from './profiles.js';
import { NativeProfileTagIndex } from './profile-tags.js';
import {
  requiredProfileApplications,
  type NativeRequiredProfileCompletion,
} from './required-profile-applications.js';
import { expandedProfileApplicationScopes } from './profile-scope.js';
import {
  parseUmlModelJson,
  SemanticReferenceIndex,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlProfileIdentity,
  type UmlStereotypeApplication,
} from './resources.js';

const key = (id: UmlProfileIdentity) => JSON.stringify([id.resource, id.ref]);
export interface NativeProfileApplicationInfo {
  readonly identity: UmlProfileIdentity;
  readonly package: UmlProfileIdentity;
  readonly profile: NativeProfileInfo<boolean>;
}
export interface NativeStereotypeApplicationInfo {
  readonly instance: UmlStereotypeApplication;
  readonly definition: NativeStereotypeDefinition<boolean>;
  readonly profileApplication: UmlProfileIdentity;
}
export interface NativeProfileApplicationReport {
  readonly status: 'pass-facet' | 'invalid' | 'unsupported';
  readonly profileApplications: number;
  readonly stereotypeInstances: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly completion?: NativeRequiredProfileCompletion;
  readonly fullModelValidation: false;
}

/** Validate ProfileApplication scope and concrete Stereotype instances. */
export class NativeProfileApplicationIndex {
  readonly definitions: NativeProfileIndex<boolean>;
  readonly document: UmlModelDocument;
  readonly tags: NativeProfileTagIndex;
  readonly capabilities = immutableData({
    explicitPackageApplications: true,
    stereotypeClassifierInstances: true,
    nativeSubtypeApplicability: true,
    definitionHashBinding: true,
    typedValues: true,
    fullModelValidation: false,
  } as const);
  #applications: NativeProfileApplicationInfo[] = [];
  #instances: NativeStereotypeApplicationInfo[] = [];
  #diagnostics: SemanticDiagnostic[] = [];
  #completion?: NativeRequiredProfileCompletion;
  #consumeIndexWork?: () => void;
  constructor(
    input: UmlModelDocument,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly consumeWork?: (identity: UmlProfileIdentity) => void;
      readonly completeApplications?: boolean;
      readonly consumeIndexWork?: () => void;
    } = {},
  ) {
    const consumeIndexWork = nativeIndexWorkConsumer(options.consumeIndexWork);
    this.#consumeIndexWork = consumeIndexWork;
    if (options.completeApplications !== undefined && typeof options.completeApplications !== 'boolean')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'profile-completion-option',
          path: '/options/completeApplications',
          message: 'completeApplications must be an explicit Boolean.',
          hint: 'Select true for the required-application completeness boundary;false or omission retains partial construction.',
        },
      ]);
    const document = parseUmlModelJson(input),
      maxSteps = options.maxSteps ?? 100000,
      data = document.profileData;
    let work =
      (data?.bindings.length ?? 0) +
      (data?.instances.reduce(
        (n, s) =>
          n + 1 + (s.baseProperties?.length ?? 0) + s.values.reduce((a, v) => a + 1 + v.values.length, 0),
        0,
      ) ?? 0);
    for (const r of document.resources)
      for (const e of r.elements) {
        consumeIndexWork?.();
        for (const values of Object.values(e.properties)) for (const _ of values) consumeIndexWork?.();
        work += 1 + Object.values(e.properties).reduce((n, v) => n + v.length, 0);
      }
    if (Number.isSafeInteger(maxSteps) && maxSteps > 0 && work > maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'profile-work-budget-exhausted',
          message: 'Definitions, bindings and instances exceed the declared work budget.',
          path: '/profileData',
          hint: 'Reduce the explicit resource/application set or increase maxSteps; no partial result is accepted.',
        },
      ]);
    if (options.consumeWork) {
      const first = data?.instances[0],
        resource = document.resources[0],
        element = resource?.elements[0],
        anchor = first
          ? { resource: first.resource, ref: first.id }
          : resource && element
            ? { resource: resource.uri, ref: element.id }
            : { resource: 'urn:inkstick:profile-work', ref: 'input' };
      for (let at = 0; at < work; at++) options.consumeWork(anchor);
    }
    const consumeWork =
      data?.version === 2
        ? (identity: UmlProfileIdentity) => {
            if (++work > maxSteps)
              throw new SemanticDataError([
                {
                  severity: 'error',
                  category: 'inconclusive',
                  code: 'profile-work-budget-exhausted',
                  message:
                    'Expanded definitions,applications and typed tags exhausted the shared request budget.',
                  path: '/profileData',
                  resourceUri: identity.resource,
                  elementId: identity.ref,
                  hint: 'Increase the enclosing profile work limit;no complete result was established.',
                },
              ]);
            options.consumeWork?.(identity);
          }
        : undefined;
    this.definitions = nativeProfileDefinitions(document, { ...options, consumeWork });
    this.definitions.assertProfiles();
    this.document = this.definitions.document;
    const catalog = getUmlMetamodelCatalog(document.umlVersion),
      references = new SemanticReferenceIndex(document),
      profiles = new Map(this.definitions.profiles().map((p) => [key(p.identity), p]));
    const bindings = new Map<string, NonNullable<typeof data>['bindings'][number]>();
    const issue = (
      id: UmlProfileIdentity,
      path: string,
      code: string,
      message: string,
      category: SemanticDiagnostic['category'] = 'invalid-model',
    ) =>
      this.#diagnostics.push({
        severity: 'error',
        category,
        code,
        message,
        path,
        resourceUri: id.resource,
        elementId: id.ref,
        hint:
          category === 'edit-conflict'
            ? 'Use the bound immutable definition; profile revision migration is unsupported. The prior snapshot is unchanged.'
            : category === 'unsupported-capability'
              ? "Use an explicit non-strict ProfileApplication on the element's containing Package."
              : 'Correct the qualified definition/base/application identities and package scope; no mutation was published.',
      });
    for (const [i, b] of (data?.bindings ?? []).entries()) {
      consumeIndexWork?.();
      if (bindings.has(key(b.application)))
        issue(
          b.application,
          `/profileData/bindings/${i}`,
          'duplicate-profile-binding',
          'A native ProfileApplication has exactly one definition binding.',
        );
      bindings.set(key(b.application), b);
    }
    const consumed = new Set<string>(),
      scopes = new Map<string, NativeProfileApplicationInfo>();
    for (const [ri, r] of document.resources.entries())
      for (const [ei, e] of r.elements.entries())
        if (e.metaclass === 'ProfileApplication') {
          const identity = { resource: r.uri, ref: e.id },
            path = `/resources/${ri}/elements/${ei}/properties`,
            pkg = this.definitions.ownership.ownerOf(identity);
          const owner = pkg ? references.resolve(pkg) : undefined;
          if (!owner?.ok || !catalog.isSubtypeOf(owner.element.metaclass, 'Package')) {
            issue(
              identity,
              path,
              'profile-applying-package',
              'A ProfileApplication must be owned by its applying Package.',
            );
            continue;
          }
          if (e.properties.isStrict?.[0] === true)
            issue(
              identity,
              path + '/isStrict',
              'unsupported-strict-profile',
              'Strict profile filtering is outside the subset.',
              'unsupported-capability',
            );
          const targets = this.definitions.relations.referenceSet(identity, 'appliedProfile'),
            target = targets[0],
            profile = target ? profiles.get(key(target)) : undefined;
          if (targets.length !== 1 || !profile) {
            issue(
              identity,
              path + '/appliedProfile',
              'profile-definition-required',
              'ProfileApplication must resolve one supported native Profile.',
            );
            continue;
          }
          const binding = bindings.get(key(identity));
          consumed.add(key(identity));
          if (!binding)
            issue(
              identity,
              path,
              'profile-binding-required',
              'Record the explicit definition identity/hash in profileData.bindings.',
            );
          else if (
            key(binding.profile) !== key(profile.identity) ||
            binding.definitionHash !== profile.definitionHash
          )
            issue(
              identity,
              path,
              'profile-definition-conflict',
              'The ProfileApplication definition identity/hash differs from the loaded definition.',
              'edit-conflict',
            );
          const scope = JSON.stringify([key(pkg!), key(profile.identity)]);
          if (scopes.has(scope))
            issue(
              identity,
              path,
              'duplicate-package-profile',
              'A Package cannot apply the same Profile twice.',
            );
          const application = { identity, package: pkg!, profile };
          scopes.set(scope, application);
          this.#applications.push(application);
        }
    for (const [i, b] of (data?.bindings ?? []).entries())
      if (!consumed.has(key(b.application)))
        issue(
          b.application,
          `/profileData/bindings/${i}/application`,
          'orphan-profile-binding',
          'Definition binding does not identify a native ProfileApplication.',
        );
    const spendScope = (id: UmlProfileIdentity) => {
      consumeIndexWork?.();
      consumeWork?.(id);
    };
    const expandedScopes =
      data?.version === 2
        ? expandedProfileApplicationScopes(this.#applications, [...profiles.values()], spendScope)
        : undefined;
    const scopeHost = {
      ownerOf: (id: UmlProfileIdentity) => this.definitions.ownership.ownerOf(id),
      isPackage: (id: UmlProfileIdentity) => {
        const n = references.resolve(id);
        return n.ok && catalog.isSubtypeOf(n.element.metaclass, 'Package');
      },
      spend: spendScope,
      ancestors: true,
    };
    const containingPackage = (base: UmlProfileIdentity) => {
      let owner = this.definitions.ownership.ownerOf(base);
      while (owner) {
        consumeIndexWork?.();
        const node = references.resolve(owner);
        if (node.ok && catalog.isSubtypeOf(node.element.metaclass, 'Package')) return owner;
        owner = this.definitions.ownership.ownerOf(owner);
      }
      return undefined;
    };
    const pairs = new Set<string>(),
      expandedPairs: { base: UmlProfileIdentity; types: Set<string> }[] = [];
    for (const [i, instance] of (data?.instances ?? []).entries()) {
      consumeIndexWork?.();
      const identity = { resource: instance.resource, ref: instance.id },
        path = `/profileData/instances/${i}`,
        profile = profiles.get(key(instance.profile));
      if (!document.resources.some((r) => r.uri === instance.resource))
        issue(
          identity,
          path + '/resource',
          'stereotype-resource-unavailable',
          'Stereotype instance resource is not loaded.',
          'unresolved-resource',
        );
      if (!profile) {
        issue(
          identity,
          path + '/profile',
          'profile-unresolved',
          'Load the exact Profile definition.',
          'unresolved-resource',
        );
        continue;
      }
      if (profile.definitionHash !== instance.definitionHash)
        issue(
          identity,
          path + '/definitionHash',
          'profile-definition-conflict',
          'Stereotype instance refers to a stale or conflicting profile definition.',
          'edit-conflict',
        );
      const definition = profile.stereotypes.find((s) => key(s.identity) === key(instance.stereotype));
      if (!definition) {
        issue(
          identity,
          path + '/stereotype',
          'stereotype-definition-required',
          'The classifier is not a stereotype owned by the referenced Profile.',
        );
        continue;
      }
      const base = references.resolve(instance.base, instance.resource, {
        path: path + '/base',
        elementId: instance.id,
      });
      if (!base.ok) {
        this.#diagnostics.push(base.diagnostic);
        continue;
      }
      consumeIndexWork?.();
      consumeWork?.(identity);
      const extensions = nativeStereotypeExtensions(definition);
      if (data?.version === 2) {
        if (
          profile.importScope?.members.some(
            (member) => key(member.identity) === key(definition.identity) && member.visibility === 'private',
          )
        )
          issue(
            identity,
            path + '/stereotype',
            'private-stereotype-application',
            'A private Stereotype is unavailable for model application.',
          );
        if ('isAbstract' in definition && definition.isAbstract)
          issue(
            identity,
            path + '/stereotype',
            'abstract-stereotype-application',
            'An abstract Stereotype cannot be instantiated directly.',
          );
        // UML 2.5.1 §12.4.9.6 permits multiple candidate base Properties
        // on the definition. Exactly one is active on this instance.
        if (instance.baseProperties?.length !== 1)
          issue(
            identity,
            path + '/baseProperties',
            'profile-base-properties-one-active',
            'A Stereotype instance has one active base Property for its one base element.',
          );
        for (const [j, property] of (instance.baseProperties ?? []).entries()) {
          consumeIndexWork?.();
          consumeWork?.(identity);
          const resolved = references.resolve(property, instance.resource, {
            path: path + '/baseProperties/' + j,
            elementId: instance.id,
          });
          if (!resolved.ok) {
            this.#diagnostics.push(resolved.diagnostic);
            continue;
          }
          const binding = extensions.find((e) => key(e.baseProperty) === key(property));
          if (!binding)
            issue(
              identity,
              path + '/baseProperties/' + j,
              'stereotype-base-property',
              'The active Property is not an effective Extension base of this Stereotype.',
            );
          else if (!catalog.isSubtypeOf(base.element.metaclass, binding.target))
            issue(
              identity,
              path + '/base',
              'stereotype-base-incompatible',
              base.element.metaclass + ' does not conform to native ' + binding.target + '.',
            );
        }
        const types = new Set([
          key(definition.identity),
          ...('inheritance' in definition ? definition.inheritance.ancestors.map(key) : []),
        ]);
        if (
          expandedPairs.some(
            (p) => key(p.base) === key(instance.base) && [...types].some((t) => p.types.has(t)),
          )
        )
          issue(
            identity,
            path,
            'duplicate-stereotype-application',
            'A Stereotype or its inherited subtype is already applied to this base.',
          );
        expandedPairs.push({ base: instance.base, types });
      } else if (!extensions[0] || !catalog.isSubtypeOf(base.element.metaclass, extensions[0].target))
        issue(
          identity,
          path + '/base',
          'stereotype-base-incompatible',
          base.element.metaclass + ' does not conform to native ' + extensions[0]?.target + '.',
        );
      const pkg = expandedScopes ? undefined : containingPackage(instance.base);
      const candidates = expandedScopes?.candidates(instance.base, definition.identity, scopeHost);
      const application =
        candidates?.length === 1
          ? candidates[0]
          : pkg
            ? scopes.get(JSON.stringify([key(pkg), key(profile.identity)]))
            : undefined;
      if ((candidates?.length ?? 0) > 1) {
        issue(
          identity,
          path + '/base',
          'profile-application-scope-ambiguous',
          'More than one application at the nearest Package indirectly makes this Stereotype available. Explicitly apply its defining Profile there.',
          'unsupported-capability',
        );
      } else if (!application) {
        let ancestor = pkg ? this.definitions.ownership.ownerOf(pkg) : undefined,
          implicit = false;
        while (ancestor) {
          consumeIndexWork?.();
          if (scopes.has(JSON.stringify([key(ancestor), key(profile.identity)]))) implicit = true;
          ancestor = this.definitions.ownership.ownerOf(ancestor);
        }
        issue(
          identity,
          path + '/base',
          implicit ? 'unsupported-ancestor-profile-scope' : 'profile-not-applied',
          implicit
            ? 'Implicit ancestor-package profile applicability is unsupported.'
            : expandedScopes
              ? 'An explicit application at the containing or an ancestor Package must make this Stereotype available.'
              : 'The containing Package must explicitly apply this Profile.',
          implicit ? 'unsupported-capability' : 'invalid-model',
        );
      }
      const pair = JSON.stringify([key(instance.stereotype), key(instance.base)]);
      if (pairs.has(pair))
        issue(
          identity,
          path,
          'duplicate-stereotype-application',
          'This stereotype is already applied to the same base element.',
        );
      pairs.add(pair);
      if (application)
        this.#instances.push({ instance, definition, profileApplication: application.identity });
    }
    this.tags = new NativeProfileTagIndex(this.definitions, { ...options, consumeWork });
    this.#diagnostics.push(...this.tags.inspect().diagnostics);
    if (options.completeApplications === true && !this.#diagnostics.length) {
      const result = requiredProfileApplications(
        document,
        this.#applications,
        this.#instances,
        this.definitions.ownership,
        spendScope,
        expandedScopes,
      );
      this.#completion = immutableData(result.completion);
      this.#diagnostics.push(...result.diagnostics);
    }
    immutableData(this.#applications);
    immutableData(this.#instances);
    immutableData(this.#diagnostics);
    Object.freeze(this);
  }
  inspect(): NativeProfileApplicationReport {
    this.#consumeIndexWork?.();
    return immutableData({
      status: this.#diagnostics.some((d) => d.category !== 'unsupported-capability')
        ? 'invalid'
        : this.#diagnostics.length
          ? 'unsupported'
          : 'pass-facet',
      profileApplications: this.#applications.length,
      stereotypeInstances: this.#instances.length,
      diagnostics: this.#diagnostics,
      ...(this.#completion ? { completion: this.#completion } : {}),
      fullModelValidation: false,
    });
  }
  assertApplications(): void {
    if (this.#diagnostics.length) throw new SemanticDataError(this.#diagnostics);
  }
  applications(): readonly NativeProfileApplicationInfo[] {
    this.#consumeIndexWork?.();
    this.assertApplications();
    return this.#applications;
  }
  instances(): readonly NativeStereotypeApplicationInfo[] {
    this.#consumeIndexWork?.();
    this.assertApplications();
    return this.#instances;
  }
}

/** Pure atomic admission: failure cannot change the supplied immutable snapshot. */
export function applyNativeUmlProfile(
  input: UmlModelDocument,
  spec: { readonly id: string; readonly package: UmlProfileIdentity; readonly profile: UmlProfileIdentity },
): UmlModelDocument {
  const before = parseUmlModelJson(input),
    definitions = nativeProfileDefinitions(before),
    profile = definitions.profile(spec.profile),
    references = new SemanticReferenceIndex(before),
    pkg = references.resolve(spec.package);
  if (!pkg.ok) throw new SemanticDataError([pkg.diagnostic]);
  if (!getUmlMetamodelCatalog(before.umlVersion).isSubtypeOf(pkg.element.metaclass, 'Package'))
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'invalid-model',
        code: 'profile-applying-package',
        path: '',
        message: 'Profile application requires a native Package.',
        hint: "Select the element's containing Package or Model.",
      },
    ]);
  const identity = { resource: spec.package.resource, ref: spec.id },
    existing = definitions.relations.referenceSet(spec.package, 'profileApplication');
  const candidate = parseUmlModelJson({
    ...before,
    resources: before.resources.map((r) =>
      r.uri !== identity.resource
        ? r
        : {
            ...r,
            elements: [
              ...r.elements.map((e) =>
                e.id !== spec.package.ref
                  ? e
                  : { ...e, properties: { ...e.properties, profileApplication: [...existing, identity] } },
              ),
              {
                id: spec.id,
                metaclass: 'ProfileApplication',
                properties: {
                  applyingPackage: [spec.package],
                  appliedProfile: [spec.profile],
                  isStrict: [false],
                },
              },
            ],
          },
    ),
    profileData: {
      version: before.profileData?.version ?? 1,
      bindings: [
        ...(before.profileData?.bindings ?? []),
        { application: identity, profile: profile.identity, definitionHash: profile.definitionHash },
      ],
      instances: before.profileData?.instances ?? [],
    },
  });
  new NativeProfileApplicationIndex(candidate).assertApplications();
  return candidate;
}

export function applyNativeUmlStereotype(
  input: UmlModelDocument,
  spec: {
    readonly id: string;
    readonly resource: string;
    readonly profile: UmlProfileIdentity;
    readonly stereotype: UmlProfileIdentity;
    readonly base: UmlProfileIdentity;
    readonly values?: UmlStereotypeApplication['values'];
    readonly baseProperties?: readonly UmlProfileIdentity[];
  },
): UmlModelDocument {
  const before = parseUmlModelJson(input),
    definitions = nativeProfileDefinitions(before),
    profile = definitions.profile(spec.profile);
  if (spec.baseProperties !== undefined && before.profileData?.version !== 2)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'profile-base-properties-require-v2',
        path: '/profileData',
        message: 'Explicit base Property roles require carrier version2.',
        hint: 'Keep version1 data unchanged;use an explicitly authored version2 carrier for expanded applications.',
      },
    ]);
  const instance: UmlStereotypeApplication = {
    id: spec.id,
    resource: spec.resource,
    profile: spec.profile,
    definitionHash: profile.definitionHash,
    stereotype: spec.stereotype,
    base: spec.base,
    values: spec.values ?? [],
    ...(before.profileData?.version === 2
      ? {
          baseProperties: nativeStereotypeBaseProperties(
            before,
            profile.stereotypes.find((s) => key(s.identity) === key(spec.stereotype)),
            spec.base,
            spec.baseProperties,
          ),
        }
      : {}),
  };
  const candidate = parseUmlModelJson({
    ...before,
    profileData: {
      version: before.profileData?.version ?? 1,
      bindings: before.profileData?.bindings ?? [],
      instances: [...(before.profileData?.instances ?? []), instance],
    },
  });
  new NativeProfileApplicationIndex(candidate).assertApplications();
  return candidate;
}
