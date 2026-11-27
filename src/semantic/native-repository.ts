import { nativeWorkConsumer } from './native-work.js';
import { NativeRedefinitionIndex } from './redefinitions.js';
import { NativePackageMergeIndex } from './package-merges.js';
import { assertNativePackageMergeTopology } from './package-merge-native-graph.js';
import { NativeTemplateIndex } from './templates.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { NativeProfileIndex, nativeStereotypeBaseProperties } from './profiles.js';
import { createNativeUmlProfile, type NativeProfileDefinition } from './profile-builder.js';
import { nativeProfileLibraries } from './profile-library.js';
import { expandedProfileApplicationScopes } from './profile-scope.js';
import { NativeCallActionIndex } from './calls.js';
import { NativeOperationIndex } from './operations.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeInstanceIndex } from './instances.js';
import { NativeAssociationIndex } from './associations.js';
import { NativePropertyIndex } from './property-rules.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { NativeReferenceRelations } from './relations.js';
import { SemanticResourceTransaction } from './repository.js';
import {
  parseUmlModelJson,
  SemanticDataError,
  SemanticReferenceIndex,
  type UmlModelDocument,
  type UmlModelReference,
  type UmlModelAtom,
  type UmlProfileIdentity,
  type UmlStereotypeApplication,
} from './resources.js';

const key = (identity: UmlModelIdentity) => JSON.stringify([identity.resource, identity.ref]);

/** Publish a native model revision after validating the whole staged candidate. */
export class NativeOwnershipRepository {
  readonly capabilities = immutableData({
    atomicRecords: true,
    nativeOwnership: true,
    cascadingDeletion: true,
    storedPropertyChecks: true,
    referenceImplications: true,
    knownReferenceCardinality: true,
    instanceSlotChecks: true,
    associationChecks: true,
    propertySemanticChecks: true,
    operationSignatureChecks: true,
    classifierFeatureChecks: true,
    callSignatureChecks: true,
    portSemanticChecks: true,
    templateSemanticChecks: true,
    fullModelValidation: false,
    viewIntegration: false,
  } as const);
  #redefinitions?: NativeRedefinitionIndex;
  #packageMerges?: NativePackageMergeIndex;
  #ownership: NativeOwnershipIndex;
  #relations: NativeReferenceRelations;
  #instances: NativeInstanceIndex;
  #associations: NativeAssociationIndex;
  #properties: NativePropertyIndex;
  #operations: NativeOperationIndex;
  #calls: NativeCallActionIndex;
  #templates: NativeTemplateIndex;
  #consumeWork?: () => void;
  #revision = 0;
  readonly maxReferenceFacts: number;
  readonly maxClassifierSteps: number;
  readonly maxTemplateBindings: number;
  constructor(
    document: UmlModelDocument,
    options: {
      readonly maxReferenceFacts?: number;
      readonly maxClassifierSteps?: number;
      readonly maxTemplateBindings?: number;
      readonly consumeWork?: () => void;
    } = {},
  ) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.maxReferenceFacts = options.maxReferenceFacts ?? 100000;
    this.maxClassifierSteps = options.maxClassifierSteps ?? 100000;
    this.maxTemplateBindings = options.maxTemplateBindings ?? 64;
    new NativeStoredPropertyIndex(document, { consumeWork: this.#consumeWork }).assertStoredProperties();
    this.#ownership = new NativeOwnershipIndex(document, { consumeWork: this.#consumeWork });
    assertNativePackageMergeTopology(
      this.#ownership.document,
      (id) => this.#ownership.ownerOf(id),
      this.maxClassifierSteps,
      { consumeWork: this.#consumeWork },
    );
    this.#relations = new NativeReferenceRelations(document, {
      maxFacts: this.maxReferenceFacts,
      consumeWork: this.#consumeWork,
    });
    this.#instances = new NativeInstanceIndex(this.#relations, {
      maxClassifierSteps: this.maxClassifierSteps,
      consumeWork: this.#consumeWork,
    });
    this.#instances.classifiers.assertFeatures();
    this.#associations = new NativeAssociationIndex(this.#instances.classifiers, {
      maxSteps: this.maxClassifierSteps,
      consumeWork: this.#consumeWork,
    });
    this.#associations.assertAssociations();
    this.#properties = new NativePropertyIndex(this.#relations, {
      maxSteps: this.maxClassifierSteps,
      consumeWork: this.#consumeWork,
    });
    this.#properties.assertProperties();
    this.#instances.assertInstances();
    this.#operations = new NativeOperationIndex(this.#relations, {
      maxSteps: this.maxClassifierSteps,
      consumeIndexWork: this.#consumeWork,
    });
    this.#operations.assertOperations();
    this.#calls = new NativeCallActionIndex(this.#instances.classifiers, {
      maxSteps: this.maxClassifierSteps,
      consumeWork: this.#consumeWork,
    });
    this.#calls.ports.assertPorts();
    this.#calls.assertCalls();
    this.#templates = new NativeTemplateIndex(this.#instances.classifiers, {
      maxSteps: this.maxClassifierSteps,
      maxTemplateBindings: this.maxTemplateBindings,
      consumeWork: this.#consumeWork,
    });
    this.#templates.assertTemplates();
    if (document.profileData)
      new NativeProfileApplicationIndex(document, {
        maxSteps: this.maxClassifierSteps,
        maxReferenceFacts: this.maxReferenceFacts,
        consumeIndexWork: this.#consumeWork,
      }).assertApplications();
    Object.freeze(this);
  }
  get revision(): number {
    return this.#revision;
  }
  snapshot(): UmlModelDocument {
    return this.#ownership.document;
  }
  ownership(): NativeOwnershipIndex {
    return this.#ownership;
  }
  redefinitions(): NativeRedefinitionIndex {
    return (this.#redefinitions ??= new NativeRedefinitionIndex(this.#relations, {
      maxSteps: this.maxClassifierSteps,
      consumeIndexWork: this.#consumeWork,
    }));
  }
  relations(): NativeReferenceRelations {
    return this.#relations;
  }
  instances(): NativeInstanceIndex {
    return this.#instances;
  }
  classifiers() {
    return this.#instances.classifiers;
  }
  associations(): NativeAssociationIndex {
    return this.#associations;
  }
  propertySemantics(): NativePropertyIndex {
    return this.#properties;
  }
  operations(): NativeOperationIndex {
    return this.#operations;
  }
  behaviors() {
    return this.#operations.behaviors();
  }
  ocl() {
    return this.#operations.ocl();
  }
  calls(): NativeCallActionIndex {
    return this.#calls;
  }
  ports() {
    return this.#calls.ports;
  }
  templates() {
    return this.#templates;
  }
  packageMerges(): NativePackageMergeIndex {
    return (this.#packageMerges ??= new NativePackageMergeIndex(this.#relations, {
      maxSteps: this.maxClassifierSteps, consumeWork: this.#consumeWork,
    }));
  }
  #install(
    candidate: UmlModelDocument,
    revision: number,
    completeProfileApplications = false,
  ): UmlModelDocument {
    if (revision !== this.#revision)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'edit-conflict',
          code: 'stale-transaction',
          message: `Transaction revision ${revision} differs from current revision ${this.#revision}.`,
          path: '',
          hint: 'Start from the current snapshot;no staged deletion or edit was published.',
        },
      ]);
    new NativeStoredPropertyIndex(candidate, { consumeWork: this.#consumeWork }).assertStoredProperties();
    const ownership = new NativeOwnershipIndex(candidate, { consumeWork: this.#consumeWork });
    assertNativePackageMergeTopology(
      ownership.document,
      (id) => ownership.ownerOf(id),
      this.maxClassifierSteps,
      { consumeWork: this.#consumeWork },
    );
    const relations = new NativeReferenceRelations(candidate, {
      maxFacts: this.maxReferenceFacts,
      consumeWork: this.#consumeWork,
    });
    const instances = new NativeInstanceIndex(relations, {
      maxClassifierSteps: this.maxClassifierSteps,
      consumeWork: this.#consumeWork,
    });
    instances.classifiers.assertFeatures();
    const associations = new NativeAssociationIndex(instances.classifiers, {
      maxSteps: this.maxClassifierSteps,
      consumeWork: this.#consumeWork,
    });
    associations.assertAssociations();
    instances.assertInstances();
    const properties = new NativePropertyIndex(relations, {
      maxSteps: this.maxClassifierSteps,
      consumeWork: this.#consumeWork,
    });
    properties.assertProperties();
    const operations = new NativeOperationIndex(relations, {
      maxSteps: this.maxClassifierSteps,
      consumeIndexWork: this.#consumeWork,
    });
    operations.assertOperations();
    const calls = new NativeCallActionIndex(instances.classifiers, {
      maxSteps: this.maxClassifierSteps,
      consumeWork: this.#consumeWork,
    });
    calls.ports.assertPorts();
    calls.assertCalls();
    const templates = new NativeTemplateIndex(instances.classifiers, {
      maxSteps: this.maxClassifierSteps,
      maxTemplateBindings: this.maxTemplateBindings,
      consumeWork: this.#consumeWork,
    });
    templates.assertTemplates();
    if (this.snapshot().profileData && !candidate.profileData)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'edit-conflict',
          code: 'profile-carrier-removal',
          path: '/profileData',
          message: 'An active profile carrier cannot be removed through raw record replacement.',
          hint: 'Explicitly remove applications and retain the versioned empty carrier; no profile meaning was dropped.',
        },
      ]);
    if (candidate.profileData)
      new NativeProfileApplicationIndex(candidate, {
        maxSteps: this.maxClassifierSteps,
        maxReferenceFacts: this.maxReferenceFacts,
        completeApplications: completeProfileApplications,
        consumeIndexWork: this.#consumeWork,
      }).assertApplications();
    // Load indexes from the same validated candidate. Existing readers can
    // retain their previous immutable snapshot through a failed or successful edit.
    this.#redefinitions = undefined;
    this.#packageMerges = undefined;
    this.#templates = templates;
    this.#ownership = ownership;
    this.#relations = relations;
    this.#instances = instances;
    this.#associations = associations;
    this.#properties = properties;
    this.#operations = operations;
    this.#calls = calls;
    this.#revision++;
    return ownership.document;
  }
  beginTransaction(
    options: { readonly completeProfileApplications?: boolean } = {},
  ): NativeOwnershipTransaction {
    if (
      options.completeProfileApplications !== undefined &&
      typeof options.completeProfileApplications !== 'boolean'
    )
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'profile-completion-option',
          path: '/options/completeProfileApplications',
          message: 'completeProfileApplications must be an explicit Boolean.',
          hint: 'Select true for required-application checks on atomic commit;omission retains partial construction.',
        },
      ]);
    const complete = options.completeProfileApplications === true;
    return new NativeOwnershipTransaction(
      this.snapshot(),
      this.#revision,
      getUmlMetamodelCatalog(this.snapshot().umlVersion),
      (document, revision) => this.#install(document, revision, complete),
      this.maxClassifierSteps,
      this.#consumeWork,
    );
  }
}

/** Reuses record staging;publication additionally enforces native ownership. */
export class NativeOwnershipTransaction extends SemanticResourceTransaction {
  #consumeWork?: () => void;
  #scopeSteps = 0;
  #scopeLimit: number;
  constructor(
    document: UmlModelDocument,
    revision: number,
    catalog: ReturnType<typeof getUmlMetamodelCatalog>,
    install: ConstructorParameters<typeof SemanticResourceTransaction>[3],
    scopeLimit = 100000,
    consumeWork?: () => void,
  ) {
    super(document, revision, catalog, install, { consumeWork });
    this.#consumeWork = nativeWorkConsumer(consumeWork);
    if (!Number.isSafeInteger(scopeLimit) || scopeLimit < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'profile-scope-work-option',
          path: '/options/maxClassifierSteps',
          message: 'Profile scope planning requires a positive safe-integer work limit.',
          hint: 'Use the repository maxClassifierSteps option or the default100000.',
        },
      ]);
    this.#scopeLimit = scopeLimit;
  }
  #spendScope(id: UmlProfileIdentity): void {
    this.#consumeWork?.();
    if (++this.#scopeSteps > this.#scopeLimit)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'profile-scope-work-budget',
          path: '/profileData',
          resourceUri: id.resource,
          elementId: id.ref,
          message: 'Atomic profile scope planning exhausted its shared transaction budget.',
          hint: 'Increase the repository maxClassifierSteps or reduce the staged scope/deletion work;no staged records or revision were published.',
        },
      ]);
  }
  #nativeDefinitions(): NativeProfileIndex<boolean> {
    const { profileData, ...native } = this.stagedSnapshot();
    return new NativeProfileIndex(native, {
      expandedProfiles: profileData?.version === 2,
      consumeIndexWork: this.#consumeWork,
    });
  }
  #profileError(code: string, message: string, identity?: UmlProfileIdentity): never {
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'edit-conflict',
        code,
        path: '/profileData',
        resourceUri: identity?.resource,
        elementId: identity?.ref,
        message,
        hint: 'Repair the staged profile edit or start a fresh transaction; no changes have been published.',
      },
    ]);
  }
  /** Define and stage a flat native Profile, loading its pinned projections once. */
  defineProfile(specification: NativeProfileDefinition): UmlProfileIdentity {
    const resource = createNativeUmlProfile(specification),
      snapshot = this.stagedSnapshot();
    if (snapshot.resources.some((r) => r.uri === resource.uri))
      this.#profileError(
        'profile-resource-already-loaded',
        'Use explicit resource replacement for an existing definition.',
      );
    for (const library of nativeProfileLibraries().resources)
      if (!snapshot.resources.some((r) => r.uri === library.uri)) this.loadResource(library);
    this.loadResource(resource);
    if (!snapshot.profileData) this.replaceProfileDataRecords({ version: 1, bindings: [], instances: [] });
    return immutableData({ resource: resource.uri, ref: specification.id });
  }
  applyProfile(spec: {
    readonly id: string;
    readonly package: UmlProfileIdentity;
    readonly profile: UmlProfileIdentity;
  }): UmlProfileIdentity {
    const definitions = this.#nativeDefinitions(),
      profile = definitions.profile(spec.profile),
      snapshot = this.stagedSnapshot(),
      identity = { resource: spec.package.resource, ref: spec.id };
    const resolver = new SemanticReferenceIndex(snapshot),
      pkg = resolver.resolve(spec.package);
    if (!pkg.ok) throw new SemanticDataError([pkg.diagnostic]);
    if (!getUmlMetamodelCatalog(snapshot.umlVersion).isSubtypeOf(pkg.element.metaclass, 'Package'))
      this.#profileError(
        'profile-applying-package',
        'The applying element must be a native Package.',
        spec.package,
      );
    const applications = definitions.relations.referenceSet(spec.package, 'profileApplication');
    this.createElementRecord(identity.resource, {
      id: identity.ref,
      metaclass: 'ProfileApplication',
      properties: { applyingPackage: [spec.package], appliedProfile: [spec.profile], isStrict: [false] },
    });
    this.setRecordProperty(spec.package.resource, spec.package.ref, 'profileApplication', [
      ...applications,
      identity,
    ]);
    this.replaceProfileDataRecords({
      version: snapshot.profileData?.version ?? 1,
      bindings: [
        ...(snapshot.profileData?.bindings ?? []),
        { application: identity, profile: profile.identity, definitionHash: profile.definitionHash },
      ],
      instances: snapshot.profileData?.instances ?? [],
    });
    return immutableData(identity);
  }
  applyStereotype(spec: {
    readonly id: string;
    readonly resource: string;
    readonly profile: UmlProfileIdentity;
    readonly stereotype: UmlProfileIdentity;
    readonly base: UmlProfileIdentity;
    readonly values?: UmlStereotypeApplication['values'];
    readonly baseProperties?: readonly UmlProfileIdentity[];
  }): UmlProfileIdentity {
    const definitions = this.#nativeDefinitions(),
      profile = definitions.profile(spec.profile),
      snapshot = this.stagedSnapshot();
    if (spec.baseProperties !== undefined && snapshot.profileData?.version !== 2)
      this.#profileError(
        'profile-base-properties-require-v2',
        'Explicit base Property roles require an authored version2 carrier.',
      );
    const instance: UmlStereotypeApplication = {
      id: spec.id,
      resource: spec.resource,
      profile: spec.profile,
      definitionHash: profile.definitionHash,
      stereotype: spec.stereotype,
      base: spec.base,
      values: spec.values ?? [],
      ...(snapshot.profileData?.version === 2
        ? {
            baseProperties: nativeStereotypeBaseProperties(
              snapshot,
              profile.stereotypes.find((s) => key(s.identity) === key(spec.stereotype)),
              spec.base,
              spec.baseProperties,
            ),
          }
        : {}),
    };
    this.replaceProfileDataRecords({
      version: snapshot.profileData?.version ?? 1,
      bindings: snapshot.profileData?.bindings ?? [],
      instances: [...(snapshot.profileData?.instances ?? []), instance],
    });
    return immutableData({ resource: instance.resource, ref: instance.id });
  }
  setTaggedValues(
    instance: UmlProfileIdentity,
    property: UmlProfileIdentity,
    values: readonly UmlModelAtom[] | undefined,
  ): this {
    const snapshot = this.stagedSnapshot(),
      data = snapshot.profileData;
    if (!data?.instances.some((s) => key({ resource: s.resource, ref: s.id }) === key(instance)))
      this.#profileError(
        'stereotype-instance-unresolved',
        'No staged stereotype instance has this identity.',
        instance,
      );
    this.replaceProfileDataRecords({
      ...data,
      instances: data.instances.map((s) =>
        key({ resource: s.resource, ref: s.id }) !== key(instance)
          ? s
          : {
              ...s,
              values: [
                ...s.values.filter((v) => key(v.property) !== key(property)),
                ...(values === undefined ? [] : [{ property, values }]),
              ],
            },
      ),
    });
    return this;
  }
  removeStereotype(instance: UmlProfileIdentity): this {
    const snapshot = this.stagedSnapshot(),
      data = snapshot.profileData;
    if (!data?.instances.some((s) => key({ resource: s.resource, ref: s.id }) === key(instance)))
      this.#profileError(
        'stereotype-instance-unresolved',
        'No staged stereotype instance has this identity.',
        instance,
      );
    this.replaceProfileDataRecords({
      ...data,
      instances: data.instances.filter((s) => key({ resource: s.resource, ref: s.id }) !== key(instance)),
    });
    return this;
  }
  unapplyProfile(application: UmlProfileIdentity): this {
    const definitions = this.#nativeDefinitions(),
      resolver = new SemanticReferenceIndex(definitions.document),
      resolved = resolver.resolve(application);
    if (!resolved.ok) throw new SemanticDataError([resolved.diagnostic]);
    if (resolved.element.metaclass !== 'ProfileApplication')
      this.#profileError(
        'not-a-profile-application',
        'Select the native ProfileApplication identity.',
        application,
      );
    this.deleteElement(application);
    return this;
  }
  /** Remove the selected element and its transitively owned elements. */
  deleteElement(reference: UmlModelReference, fromResourceUri?: string): readonly UmlModelIdentity[] {
    return this.deleteElements([reference], fromResourceUri);
  }
  /** Multiple roots are evaluated against one coherent pre-deletion graph. */
  deleteElements(
    references: readonly UmlModelReference[],
    fromResourceUri?: string,
  ): readonly UmlModelIdentity[] {
    const before = this.stagedSnapshot(),
      { profileData, ...native } = before,
      ownership = new NativeOwnershipIndex(native, { consumeWork: this.#consumeWork });
    const resolver = new SemanticReferenceIndex(native),
      deleted = new Map<string, UmlModelIdentity>();
    for (const reference of references) {
      const result = resolver.resolve(reference, fromResourceUri);
      if (!result.ok) throw new SemanticDataError([result.diagnostic]);
      const identity = immutableData({ resource: result.target.resource, ref: result.target.ref });
      deleted.set(key(identity), identity);
      for (const child of ownership.allOwnedElements(identity)) deleted.set(key(child), child);
    }
    const catalog = getUmlMetamodelCatalog(before.umlVersion);
    // The surviving owner's composite links are the only implicit repairs.
    // Noncontainment incoming links remain and must be repaired explicitly.
    const removedApplications = (profileData?.bindings ?? [])
      .filter((b) => deleted.has(key(b.application)))
      .map((binding) => ({ binding, package: ownership.ownerOf(binding.application) }));
    const scopeHost = {
      ownerOf: (id: UmlProfileIdentity) => ownership.ownerOf(id),
      isPackage: (id: UmlProfileIdentity) => {
        const n = resolver.resolve(id);
        return n.ok && catalog.isSubtypeOf(n.element.metaclass, 'Package');
      },
      spend: (id: UmlProfileIdentity) => this.#spendScope(id),
      ancestors: true,
    };
    let oldScopes: ReturnType<typeof expandedProfileApplicationScopes> | undefined;
    let remainingScopes: typeof oldScopes;
    if (profileData?.version === 2 && removedApplications.length) {
      const definitions = this.#nativeDefinitions(),
        profiles = definitions.profiles();
      const applications = profileData.bindings.flatMap((b) => {
        this.#spendScope(b.application);
        const pkg = ownership.ownerOf(b.application);
        return pkg
          ? [{ identity: b.application, package: pkg, profile: definitions.profile(b.profile) }]
          : [];
      });
      oldScopes = expandedProfileApplicationScopes(applications, profiles, scopeHost.spend);
      const remaining = applications.filter(
        (a) => !deleted.has(key(a.identity)) && !deleted.has(key(a.package)),
      );
      remainingScopes = expandedProfileApplicationScopes(remaining, profiles, scopeHost.spend);
    }
    const containingPackage = (identity: UmlProfileIdentity) => {
      let current = ownership.ownerOf(identity);
      while (current) {
        const target = resolver.resolve(current);
        if (target.ok && catalog.isSubtypeOf(target.element.metaclass, 'Package')) return current;
        current = ownership.ownerOf(current);
      }
      return undefined;
    };
    const retainedProfileData = profileData
      ? {
          ...profileData,
          bindings: profileData.bindings.filter((b) => !deleted.has(key(b.application))),
          instances: profileData.instances.filter((s) => {
            if (deleted.has(key(s.base))) return false;
            if (oldScopes && remainingScopes)
              return (
                !oldScopes.candidates(s.base, s.stereotype, scopeHost).length ||
                !!remainingScopes.candidates(s.base, s.stereotype, scopeHost).length
              );
            const pkg = containingPackage(s.base);
            return !removedApplications.some(
              (a) =>
                a.package && pkg && key(a.package) === key(pkg) && key(a.binding.profile) === key(s.profile),
            );
          }),
        }
      : undefined;
    const after = parseUmlModelJson({
      ...before,
      ...(retainedProfileData ? { profileData: retainedProfileData } : {}),
      resources: before.resources.map((resource) => ({
        uri: resource.uri,
        elements: resource.elements
          .filter((element) => !deleted.has(key({ resource: resource.uri, ref: element.id })))
          .map((element) => ({
            ...element,
            properties: Object.fromEntries(
              Object.entries(element.properties).map(([name, values]) => {
                const property = catalog.property(element.metaclass, name);
                return [
                  name,
                  property.composite
                    ? values.filter(
                        (atom) =>
                          !(
                            atom &&
                            typeof atom === 'object' &&
                            'ref' in atom &&
                            deleted.has(key({ resource: atom.resource ?? resource.uri, ref: atom.ref }))
                          ),
                      )
                    : values,
                ];
              }),
            ),
          })),
      })),
    });
    // Complete planning precedes mutation of even the staged resource records.
    if (retainedProfileData) this.replaceProfileDataRecords(retainedProfileData);
    for (const resource of after.resources) this.replaceResourceRecords(resource);
    return immutableData([...deleted.values()]);
  }
}
