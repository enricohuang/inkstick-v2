import { nativeIndexWorkConsumer } from './native-work.js';
import { createHash } from 'node:crypto';
import { NativeExpandedProfileIndex } from './expanded-profiles.js';
import type { NativeProfileScopeMember } from './expanded-profile-imports.js';
import type { NativeStereotypeInheritance } from './stereotype-inheritance.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import { nativeProfileLibraries, nativeProfileTargets, type NativeProfileTarget } from './profile-library.js';
import {
  nativeExpandedProfileTargets,
  type NativeExpandedProfileTarget,
} from './expanded-profile-library.js';
import { NativeReferenceRelations } from './relations.js';
import {
  parseUmlModelJson,
  semanticResourceUriSchema,
  SemanticReferenceIndex,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
  type UmlModelReference,
} from './resources.js';

interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
export interface NativeFlatStereotypeDefinition {
  readonly identity: UmlModelIdentity;
  readonly name: string;
  readonly profile: UmlModelIdentity;
  readonly extension: UmlModelIdentity;
  readonly extensionEnd: UmlModelIdentity;
  readonly baseProperty: UmlModelIdentity;
  readonly target: NativeProfileTarget;
  readonly tags: readonly UmlModelIdentity[];
}
export interface NativeProfileExtensionBinding {
  readonly extension: UmlModelIdentity;
  readonly extensionEnd: UmlModelIdentity;
  readonly baseProperty: UmlModelIdentity;
  readonly declaringStereotype: UmlModelIdentity;
  readonly target: NativeExpandedProfileTarget;
  readonly required: boolean;
}
export interface NativeExpandedStereotypeDefinition {
  readonly identity: UmlModelIdentity;
  readonly name: string;
  readonly profile: UmlModelIdentity;
  readonly isAbstract: boolean;
  readonly tags: readonly UmlModelIdentity[];
  readonly effectiveTags: readonly UmlModelIdentity[];
  readonly extensions: readonly NativeProfileExtensionBinding[];
  readonly inheritance: NativeStereotypeInheritance;
}
export type NativeStereotypeDefinition<Expanded extends boolean = false> = Expanded extends true
  ? NativeExpandedStereotypeDefinition
  : NativeFlatStereotypeDefinition;
export interface NativeExpandedProfileImportScope {
  readonly members: readonly NativeProfileScopeMember[];
  readonly qualifiedStereotypes: readonly UmlModelIdentity[];
  readonly coappliedProfiles: readonly UmlModelIdentity[];
}
export interface NativeProfileInfo<Expanded extends boolean = false> {
  readonly identity: UmlModelIdentity;
  readonly namespace: string;
  readonly name: string;
  readonly definitionHash: string;
  readonly stereotypes: readonly NativeStereotypeDefinition<Expanded>[];
  readonly enumerations: readonly UmlModelIdentity[];
  readonly importScope?: NativeExpandedProfileImportScope;
}
export interface NativeProfileReport {
  readonly status: 'pass-facet' | 'invalid' | 'unsupported' | 'inconclusive';
  readonly profiles: number;
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullModelValidation: false;
}
const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);

/** Inspect native UML 2.5.1 Profile declarations and Extension roles. */
export class NativeProfileIndex<Expanded extends boolean = false> {
  readonly document: UmlModelDocument;
  readonly capabilities = immutableData({
    nativeVersion: '2.5.1',
    flatProfileDefinitions: true,
    extensionTargets: nativeProfileTargets as Expanded extends true
      ? typeof nativeExpandedProfileTargets
      : typeof nativeProfileTargets,
    profileApplications: false,
    stereotypeInstances: false,
    taggedValueSemantics: false,
    fullModelValidation: false,
    fullUmlConformance: false,
  } as const);
  readonly ownership: NativeOwnershipIndex;
  readonly relations: NativeReferenceRelations;
  #consumeIndexWork?: () => void;
  #nodes = new Map<string, Node>();
  #profiles: NativeProfileInfo<Expanded>[] = [];
  #diagnostics: SemanticDiagnostic[] = [];
  #stereotypes = new Map<string, NativeStereotypeDefinition<Expanded>>();
  constructor(
    input: UmlModelDocument,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly expandedProfiles?: Expanded;
      readonly consumeWork?: (identity: UmlModelIdentity) => void;
      readonly consumeIndexWork?: () => void;
    } = {},
  ) {
    this.#consumeIndexWork = nativeIndexWorkConsumer(options.consumeIndexWork);
    if (options.expandedProfiles === true) {
      const expanded = new NativeExpandedProfileIndex(input, options);
      this.document = expanded.document;
      this.ownership = expanded.ownership;
      this.relations = expanded.relations;
      this.#profiles = immutableData([...expanded.profiles()]) as NativeProfileInfo<Expanded>[];
      for (const profile of this.#profiles)
        for (const stereotype of profile.stereotypes) {
          this.#consumeIndexWork?.();
          this.#stereotypes.set(key(stereotype.identity), stereotype);
        }
      const capabilities = immutableData({
        ...this.capabilities,
        extensionTargets: nativeExpandedProfileTargets as typeof this.capabilities.extensionTargets,
        expandedProfileDefinitions: true,
        stereotypeInheritance: true,
        abstractStereotypes: true,
        declaredImportVisibility: true,
      });
      this.capabilities = capabilities;
      Object.freeze(this);
      return;
    }
    const document = parseUmlModelJson(input),
      maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'profile-work-budget',
          message: 'Profile work budget must be a positive safe integer.',
          path: '',
          hint: 'Supply maxSteps as a positive finite limit.',
        },
      ]);
    if (document.umlVersion !== '2.5.1')
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'profile-native-version',
          message: 'New profile semantics support native UML 2.5.1 only.',
          path: '/umlVersion',
          hint: 'Keep the native release unchanged; use a UML 2.5.1 model for this subset.',
        },
      ]);
    let steps = 0;
    for (const [ri, r] of document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        this.#consumeIndexWork?.();
        for (const values of Object.values(e.properties)) for (const _ of values) this.#consumeIndexWork?.();
        steps += 1 + Object.values(e.properties).reduce((n, v) => n + v.length, 0);
        if (steps > maxSteps)
          throw new SemanticDataError([
            {
              severity: 'error',
              category: 'inconclusive',
              code: 'profile-work-budget-exhausted',
              message: 'Profile input exceeds the declared ' + maxSteps + '-step budget.',
              path: `/resources/${ri}/elements/${ei}`,
              resourceUri: r.uri,
              elementId: e.id,
              hint: 'Reduce the explicit resource set or increase maxSteps; no complete result was established.',
            },
          ]);
        const identity = { resource: r.uri, ref: e.id };
        this.#nodes.set(key(identity), { identity, element: e, path: `/resources/${ri}/elements/${ei}` });
      }
    this.ownership = new NativeOwnershipIndex(document, { consumeWork: this.#consumeIndexWork });
    this.relations = new NativeReferenceRelations(document, {
      maxFacts: options.maxReferenceFacts,
      consumeWork: this.#consumeIndexWork,
    });
    this.document = this.ownership.document;
    const namespaces = new Map<string, Node>();
    for (const node of this.#nodes.values())
      if (node.element.metaclass === 'Profile') {
        const profile = this.#inspect(node),
          other = namespaces.get(profile.namespace);
        if (other)
          this.#issue(
            node,
            'URI',
            'profile-namespace-collision',
            'Profile namespace is already bound to ' +
              other.identity.resource +
              '#' +
              other.identity.ref +
              '.',
          );
        else namespaces.set(profile.namespace, node);
        this.#profiles.push(profile as NativeProfileInfo<Expanded>);
      }
    immutableData(this.#profiles);
    immutableData(this.#diagnostics);
    Object.freeze(this);
  }
  #issue(
    node: Node,
    field: string,
    code: string,
    message: string,
    category: SemanticDiagnostic['category'] = 'invalid-model',
  ) {
    this.#diagnostics.push({
      severity: 'error',
      category,
      code,
      message,
      path: node.path + '/properties/' + field,
      resourceUri: node.identity.resource,
      elementId: node.identity.ref,
      hint:
        category === 'unsupported-capability'
          ? 'Use the declared flat public concrete Class/Property profile subset; excluded native UML is not malformed.'
          : 'Repair the native definition identities, end roles or ownership; labels do not establish metamodel bindings.',
    });
  }
  #refs(node: Node, property: string): Node[] {
    this.#consumeIndexWork?.();
    return this.relations.referenceSet(node.identity, property).map((id) => this.#nodes.get(key(id))!);
  }
  #owner(node: Node): Node | undefined {
    this.#consumeIndexWork?.();
    const id = this.ownership.ownerOf(node.identity);
    return id ? this.#nodes.get(key(id)) : undefined;
  }
  #isOwner(node: Node, owner: Node): boolean {
    return (
      this.#owner(node)?.identity !== undefined && key(this.#owner(node)!.identity) === key(owner.identity)
    );
  }
  #unsupported(node: Node, field: string, family: string) {
    this.#issue(
      node,
      field,
      'unsupported-profile-feature',
      family + ' is outside the supported profile subset.',
      'unsupported-capability',
    );
  }
  #inspect(profile: Node): NativeProfileInfo {
    const catalog = getUmlMetamodelCatalog('2.5.1'),
      library = nativeProfileLibraries(),
      multiplicity = new NativeMultiplicityIndex(this.document, { consumeWork: this.#consumeIndexWork });
    const text = (node: Node, name: string) => node.element.properties[name]?.[0] as string | undefined;
    const namespace = text(profile, 'URI') ?? '',
      name = text(profile, 'name') ?? '';
    if (!semanticResourceUriSchema.safeParse(namespace).success)
      this.#issue(profile, 'URI', 'profile-namespace-required', 'A stable absolute Profile URI is required.');
    if (!name)
      this.#issue(
        profile,
        'name',
        'profile-name-required',
        'A Profile name is required for qualified discovery.',
      );
    if (this.#owner(profile)) this.#unsupported(profile, 'nestingPackage', 'nested/imported profiles');
    const descendants = this.ownership
      .allOwnedElements(profile.identity)
      .map((id) => this.#nodes.get(key(id))!);
    const allowed = new Set([
      'Stereotype',
      'Extension',
      'ExtensionEnd',
      'Property',
      'Enumeration',
      'EnumerationLiteral',
      'ElementImport',
      'PackageImport',
      'LiteralString',
      'LiteralBoolean',
      'LiteralInteger',
      'LiteralReal',
      'LiteralUnlimitedNatural',
      'InstanceValue',
    ]);
    for (const node of descendants) {
      this.#consumeIndexWork?.();
      if (!allowed.has(node.element.metaclass))
        this.#unsupported(node, '', 'profile-owned ' + node.element.metaclass);
      if (
        ['ownedRule', 'ownedOperation', 'ownedBehavior', 'icon'].some(
          (p) => node.element.properties[p]?.length,
        )
      )
        this.#unsupported(node, '', 'executable constraints/operations/behaviors or icons');
    }
    const imports = this.#refs(profile, 'metamodelReference').flatMap((n) =>
      this.#refs(n, 'importedPackage'),
    );
    if (
      !imports.some(
        (n) =>
          n.identity.resource === library.metamodel.uri &&
          n.identity.ref === '_0' &&
          n.element.properties.URI?.[0] === catalog.definition('_0').facts!.URI,
      )
    )
      this.#issue(
        profile,
        'metamodelReference',
        'profile-metamodel-binding',
        'Explicitly import the pinned UML metamodel Package.',
      );
    const primitiveImports = this.#refs(profile, 'packageImport').flatMap((n) =>
      this.#refs(n, 'importedPackage'),
    );
    if (
      !primitiveImports.some(
        (n) =>
          n.identity.resource === library.primitives.resource.uri &&
          n.identity.ref === '_0' &&
          n.element.properties.URI?.[0] === library.primitives.packageUri,
      )
    )
      this.#issue(
        profile,
        'packageImport',
        'profile-primitive-binding',
        'Explicitly import the dated PrimitiveTypes Package.',
      );
    if (primitiveImports.some((n) => n.element.metaclass === 'Profile'))
      this.#unsupported(profile, 'packageImport', 'nested/imported profiles');
    const references = this.#refs(profile, 'metaclassReference').flatMap((n) =>
      this.#refs(n, 'importedElement'),
    );
    const stereotypes: NativeStereotypeDefinition[] = [],
      enumerations = descendants.filter((n) => n.element.metaclass === 'Enumeration');
    const classifierNames = new Set<string>();
    for (const n of descendants.filter((n) => ['Stereotype', 'Enumeration'].includes(n.element.metaclass))) {
      const label = text(n, 'name');
      if (!label)
        this.#issue(
          n,
          'name',
          'profile-classifier-name',
          'A named profile classifier requires a nonempty name.',
        );
      else if (classifierNames.has(label))
        this.#issue(
          n,
          'name',
          'profile-classifier-name-collision',
          'Profile classifiers must have distinct names within their namespace.',
        );
      else classifierNames.add(label);
    }
    // UML 2.5.1 §§12.3.3.6–12.3.3.7 distinguish the Stereotype's base
    // Property from the Extension-owned end typed by the Stereotype.
    const extensions = descendants.filter((n) => n.element.metaclass === 'Extension'),
      used = new Set<string>();
    for (const s of descendants.filter((n) => n.element.metaclass === 'Stereotype')) {
      if (!this.#isOwner(s, profile)) this.#unsupported(s, 'owner', 'nested stereotypes');
      if (s.element.properties.isAbstract?.[0] === true)
        this.#unsupported(s, 'isAbstract', 'abstract stereotypes');
      if (
        s.element.properties.visibility?.[0] !== undefined &&
        s.element.properties.visibility[0] !== 'public'
      )
        this.#unsupported(s, 'visibility', 'non-public stereotypes');
      if (s.element.properties.generalization?.length)
        this.#unsupported(s, 'generalization', 'stereotype inheritance');
      const candidates = extensions.filter((e) =>
        this.#refs(e, 'ownedEnd').some((end) =>
          this.#refs(end, 'type').some((t) => key(t.identity) === key(s.identity)),
        ),
      );
      if (candidates.length !== 1) {
        this.#unsupported(s, '', 'zero or multiple extensions per stereotype');
        continue;
      }
      const extension = candidates[0]!,
        ends = this.#refs(extension, 'ownedEnd'),
        members = this.#refs(extension, 'memberEnd');
      used.add(key(extension.identity));
      const end = ends[0],
        base = members.find((n) => !ends.some((o) => key(o.identity) === key(n.identity)));
      if (ends.length !== 1 || members.length !== 2 || !end || !base) {
        this.#issue(
          extension,
          'memberEnd',
          'profile-extension-ends',
          'An Extension has exactly one owned ExtensionEnd and one stereotype-owned base Property.',
        );
        continue;
      }
      if (
        end.element.metaclass !== 'ExtensionEnd' ||
        base.element.metaclass !== 'Property' ||
        !this.#isOwner(end, extension) ||
        !this.#isOwner(base, s) ||
        !this.#isOwner(extension, profile)
      )
        this.#issue(
          extension,
          'ownedEnd',
          'profile-extension-ownership',
          'Extension/end/base ownership or native end metaclasses are inconsistent.',
        );
      const types = this.#refs(base, 'type'),
        type = types[0],
        target = type?.identity.ref as NativeProfileTarget;
      if (
        !type ||
        types.length !== 1 ||
        type.identity.resource !== library.metamodel.uri ||
        !nativeProfileTargets.includes(target) ||
        type.element.metaclass !== 'Class' ||
        text(type, 'name') !== catalog.metaclass(target).facts!.name ||
        this.#owner(type)?.identity.resource !== library.metamodel.uri ||
        this.#owner(type)?.identity.ref !== catalog.metaclass(target).owner ||
        !references.some((n) => key(n.identity) === key(type.identity))
      ) {
        const native =
          type?.identity.resource === library.metamodel.uri &&
          catalog.definitions(type.identity.ref).some((d) => d.kind === 'Class');
        if (native && !nativeProfileTargets.includes(target))
          this.#unsupported(base, 'type', 'extension targets other than Class/Property');
        else
          this.#issue(
            base,
            'type',
            'profile-base-metaclass',
            'The base Property must reference the explicitly imported pinned Class or Property metaclass.',
          );
        continue;
      }
      if (text(base, 'name') !== 'base_' + target)
        this.#issue(base, 'name', 'profile-base-name', 'The base Property name must be base_' + target + '.');
      if (end.element.properties.aggregation?.[0] !== 'composite')
        this.#issue(
          end,
          'aggregation',
          'ExtensionEnd-aggregation',
          'ExtensionEnd aggregation must be composite.',
        );
      const bounds = multiplicity.multiplicity(end.identity),
        baseBounds = multiplicity.multiplicity(base.identity);
      if (bounds.upper !== '1' || !['0', '1'].includes(bounds.lower))
        this.#issue(
          end,
          'lowerValue',
          'ExtensionEnd-multiplicity',
          'ExtensionEnd multiplicity must be 0..1 or 1..1.',
        );
      if (bounds.lower === '1') this.#unsupported(extension, 'ownedEnd', 'required extensions');
      if (
        extension.element.properties.isRequired?.[0] !== undefined &&
        extension.element.properties.isRequired[0] !== (bounds.lower === '1')
      )
        this.#issue(
          extension,
          'isRequired',
          'profile-required-mismatch',
          'Stored isRequired disagrees with the native ExtensionEnd lower bound.',
        );
      // UML 2.5.1 §12.4.9.6 fixes the single Extension base role at 1..1.
      if (baseBounds.lower !== '1' || baseBounds.upper !== '1')
        this.#issue(
          base,
          'lowerValue',
          'Stereotype-base_property_multiplicity_single_extension',
          'The single base Property has multiplicity 1..1.',
        );
      stereotypes.push({
        identity: s.identity,
        name: text(s, 'name') ?? '',
        profile: profile.identity,
        extension: extension.identity,
        extensionEnd: end.identity,
        baseProperty: base.identity,
        target,
        tags: this.#refs(s, 'ownedAttribute')
          .filter((n) => key(n.identity) !== key(base.identity))
          .map((n) => n.identity),
      });
    }
    for (const e of extensions)
      if (!used.has(key(e.identity)))
        this.#issue(
          e,
          'ownedEnd',
          'profile-extension-stereotype',
          'The ExtensionEnd must be typed by a stereotype in its owning Profile.',
        );
    for (const e of enumerations)
      if (!this.#isOwner(e, profile)) this.#unsupported(e, 'owner', 'nested profile Enumerations');
    // Hash only the definition subtree; resource order and unrelated models do not revise it.
    const canonical = [profile, ...descendants]
      .sort((a, b) => key(a.identity).localeCompare(key(b.identity)))
      .map((n) => ({
        identity: n.identity,
        metaclass: n.element.metaclass,
        properties: Object.fromEntries(
          Object.entries(n.element.properties)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([p, values]) => [
              p,
              values.map((v) =>
                v && typeof v === 'object' && 'ref' in v
                  ? { ref: v.ref, resource: v.resource ?? n.identity.resource }
                  : v,
              ),
            ]),
        ),
      }));
    return {
      identity: profile.identity,
      namespace,
      name,
      definitionHash: createHash('sha256').update(JSON.stringify(canonical)).digest('hex'),
      stereotypes,
      enumerations: enumerations.map((n) => n.identity),
    };
  }
  inspect(): NativeProfileReport {
    this.#consumeIndexWork?.();
    return immutableData({
      status: this.#diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : this.#diagnostics.some((d) => d.category === 'inconclusive')
          ? 'inconclusive'
          : this.#diagnostics.length
            ? 'unsupported'
            : 'pass-facet',
      profiles: this.#profiles.length,
      diagnostics: this.#diagnostics,
      fullModelValidation: false,
    });
  }
  assertProfiles(): void {
    if (this.#diagnostics.length) throw new SemanticDataError(this.#diagnostics);
  }
  profiles(): readonly NativeProfileInfo<Expanded>[] {
    this.#consumeIndexWork?.();
    this.assertProfiles();
    return this.#profiles;
  }
  profile(reference: UmlModelReference, fromResourceUri?: string): NativeProfileInfo<Expanded> {
    this.#consumeIndexWork?.();
    this.assertProfiles();
    const identity = { ref: reference.ref, resource: reference.resource ?? fromResourceUri ?? '' },
      profile = this.#profiles.find((p) => key(p.identity) === key(identity));
    if (!profile)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unresolved-resource',
          code: 'profile-unresolved',
          message: 'No supported Profile at ' + identity.resource + '#' + identity.ref + '.',
          path: '',
          resourceUri: identity.resource,
          elementId: identity.ref,
          hint: 'Supply the exact resource-qualified Profile identity.',
        },
      ]);
    return profile;
  }
  /** A name searches declared local/imported names; an identity also resolves qualified nested members. */
  stereotypeInScope(
    scope: UmlModelIdentity,
    selector: UmlModelIdentity | string,
  ): NativeStereotypeDefinition<Expanded> {
    const profile = this.profile(scope);
    const imports = profile.importScope;
    const matches = new Map<string, NativeStereotypeDefinition<Expanded>>();
    const add = (id: UmlModelIdentity) => {
      const definition = this.#stereotypes.get(key(id));
      if (definition) matches.set(key(id), definition);
    };
    if (imports) {
      if (typeof selector === 'string') {
        for (const member of imports.members) {
          this.#consumeIndexWork?.();
          if (member.name === selector) add(member.identity);
        }
      } else {
        for (const id of imports.qualifiedStereotypes) {
          this.#consumeIndexWork?.();
          if (key(id) === key(selector)) add(id);
        }
      }
    } else {
      for (const definition of profile.stereotypes) {
        this.#consumeIndexWork?.();
        if (
          typeof selector === 'string'
            ? definition.name === selector
            : key(definition.identity) === key(selector)
        ) {
          matches.set(key(definition.identity), definition);
        }
      }
    }
    if (matches.size === 1) return matches.values().next().value!;
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unresolved-resource',
        code: matches.size ? 'profile-import-name-ambiguous' : 'profile-stereotype-not-visible',
        path: '/profile',
        resourceUri: scope.resource,
        elementId: scope.ref,
        message: matches.size
          ? 'Distinct visible Stereotypes share the requested name.'
          : 'The requested Stereotype does not resolve in the declared Profile scope.',
        hint: 'Select an exact resource-qualified Stereotype identity from this Profile scope.',
        ...(matches.size
          ? { relatedElements: [...matches.values()].map((definition) => definition.identity) }
          : {}),
      },
    ]);
  }
}

/** Canonical Profile carrier version 2 opts in to expanded definitions. */
export function nativeProfileDefinitions(
  input: UmlModelDocument,
  options: {
    readonly maxSteps?: number;
    readonly maxReferenceFacts?: number;
    readonly consumeWork?: (identity: UmlModelIdentity) => void;
    readonly consumeIndexWork?: () => void;
  } = {},
): NativeProfileIndex<boolean> {
  return new NativeProfileIndex(input, { ...options, expandedProfiles: input.profileData?.version === 2 });
}
export function nativeStereotypeExtensions(
  definition: NativeStereotypeDefinition<boolean>,
): readonly NativeProfileExtensionBinding[] {
  return 'extensions' in definition
    ? definition.extensions
    : [
        {
          extension: definition.extension,
          extensionEnd: definition.extensionEnd,
          baseProperty: definition.baseProperty,
          declaringStereotype: definition.identity,
          target: definition.target,
          required: false,
        },
      ];
}
export function nativeStereotypeTags(
  definition: NativeStereotypeDefinition<boolean>,
): readonly UmlModelIdentity[] {
  return 'effectiveTags' in definition ? definition.effectiveTags : definition.tags;
}
export function nativeStereotypeBaseProperties(
  document: UmlModelDocument,
  definition: NativeStereotypeDefinition<boolean> | undefined,
  base: UmlModelIdentity,
  explicit?: readonly UmlModelIdentity[],
): readonly UmlModelIdentity[] {
  if (explicit !== undefined) return explicit;
  if (!definition)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'invalid-model',
        code: 'stereotype-definition-required',
        path: '/profileData',
        message: 'Select a Stereotype from the bound Profile.',
        hint: 'Use an actual qualified definition identity.',
      },
    ]);
  const resolved = new SemanticReferenceIndex(document).resolve(base);
  if (!resolved.ok) throw new SemanticDataError([resolved.diagnostic]);
  const matches = nativeStereotypeExtensions(definition).filter((e) =>
    getUmlMetamodelCatalog(document.umlVersion).isSubtypeOf(resolved.element.metaclass, e.target),
  );
  if (matches.length !== 1)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'invalid-model',
        code: matches.length ? 'stereotype-base-property-ambiguous' : 'stereotype-base-incompatible',
        path: '/profileData',
        message: matches.length
          ? 'More than one base Property is applicable;select the actual native role explicitly.'
          : 'No effective Extension applies to this base element.',
        resourceUri: base.resource,
        elementId: base.ref,
        hint: 'Supply baseProperties with one exact effective Extension base Property;never select by declaration order.',
      },
    ]);
  return matches.map((e) => e.baseProperty);
}
