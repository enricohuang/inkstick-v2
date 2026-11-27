import { nativeIndexWorkConsumer } from './native-work.js';
import { createHash } from 'node:crypto';
import { getUmlMetamodelCatalog } from './catalog.js';
import { expandedProfileImports } from './expanded-profile-imports.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex } from './multiplicity.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import {
  nativeExpandedProfileLibraries,
  nativeExpandedProfileTargets,
  type NativeExpandedProfileTarget,
} from './expanded-profile-library.js';
import type {
  NativeExpandedStereotypeDefinition,
  NativeProfileExtensionBinding,
  NativeProfileInfo,
} from './profiles.js';
import { NativeReferenceRelations } from './relations.js';
import { NativeStereotypeInheritanceIndex } from './stereotype-inheritance.js';
import {
  parseUmlModelJson,
  semanticResourceUriSchema,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelDocument,
  type UmlModelElement,
} from './resources.js';

const key = (id: UmlModelIdentity) => JSON.stringify([id.resource, id.ref]);
interface Node {
  readonly identity: UmlModelIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}
/** Expanded definition admission. Applications and primary instance XML have their own boundaries. */
export class NativeExpandedProfileIndex {
  readonly document: UmlModelDocument;
  readonly ownership: NativeOwnershipIndex;
  readonly relations: NativeReferenceRelations;
  readonly #consumeIndexWork?: () => void;
  readonly #profiles: readonly NativeProfileInfo<true>[];
  constructor(
    input: UmlModelDocument,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly consumeWork?: (id: UmlModelIdentity) => void;
      readonly consumeIndexWork?: () => void;
    } = {},
  ) {
    const consumeIndexWork = nativeIndexWorkConsumer(options.consumeIndexWork);
    this.#consumeIndexWork = consumeIndexWork;
    const document = parseUmlModelJson(input),
      maxSteps = options.maxSteps ?? 100000;
    const nodes = new Map<string, Node>();
    const fail = (
      n: Node | undefined,
      field: string,
      code: string,
      message: string,
      category: SemanticDiagnostic['category'] = 'invalid-model',
    ): never => {
      throw new SemanticDataError([
        {
          severity: 'error',
          category,
          code,
          message,
          path: n ? n.path + '/properties/' + field : '/options/' + field,
          resourceUri: n?.identity.resource,
          elementId: n?.identity.ref,
          hint:
            category === 'unsupported-capability'
              ? 'This expanded profile phase does not support that construct;preserve the native facts and use a supported boundary.'
              : category === 'inconclusive'
                ? 'Increase the explicit shared profile work limit;no complete result was returned.'
                : 'Repair the located native profile,Extension,scope or declaration identity;names do not create metamodel bindings.',
        },
      ]);
    };
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
      fail(
        undefined,
        'maxSteps',
        'profile-work-budget',
        'Use a positive safe-integer limit.',
        'malformed-transport',
      );
    if (document.umlVersion !== '2.5.1')
      fail(
        undefined,
        'umlVersion',
        'profile-native-version',
        'Expanded profiles require native UML2.5.1.',
        'unsupported-capability',
      );
    let work = 0;
    const spend = (id: UmlModelIdentity) => {
      consumeIndexWork?.();
      if (++work > maxSteps)
        fail(
          nodes.get(key(id)),
          '',
          'profile-work-budget-exhausted',
          'Expanded profile definition work exhausted its request budget.',
          'inconclusive',
        );
      options.consumeWork?.(id);
    };
    for (const [ri, r] of document.resources.entries())
      for (const [ei, element] of r.elements.entries()) {
        const identity = { resource: r.uri, ref: element.id };
        nodes.set(key(identity), {
          identity,
          element,
          path: `/resources/${ri}/elements/${ei}`,
        });
        spend(identity);
        for (const values of Object.values(element.properties)) for (const _ of values) spend(identity);
      }
    this.ownership = new NativeOwnershipIndex(document, { consumeWork: consumeIndexWork });
    this.relations = new NativeReferenceRelations(document, {
      maxFacts: options.maxReferenceFacts,
      consumeWork: consumeIndexWork,
    });
    this.document = this.relations.document;
    const inheritance = new NativeStereotypeInheritanceIndex(this.document, {
      maxSteps,
      maxReferenceFacts: options.maxReferenceFacts,
      consumeWork: spend,
      consumeIndexWork,
    });
    const rows = new Map(inheritance.stereotypes().map((r) => [key(r.stereotype), r]));
    const catalog = getUmlMetamodelCatalog('2.5.1'),
      library = nativeExpandedProfileLibraries(),
      multiplicity = new NativeMultiplicityIndex(document, { consumeWork: consumeIndexWork });
    const refs = (n: Node, field: string) =>
      this.relations.referenceSet(n.identity, field).map((id) => {
        spend(id);
        return nodes.get(key(id))!;
      });
    const owner = (n: Node) => {
      const id = this.ownership.ownerOf(n.identity);
      return id ? nodes.get(key(id)) : undefined;
    };
    const owns = (n: Node, o: Node) => owner(n) !== undefined && key(owner(n)!.identity) === key(o.identity);
    const text = (n: Node, field: string) => n.element.properties[field]?.[0] as string | undefined;
    const children = (n: Node) =>
      this.ownership.ownedElements(n.identity).map((id) => {
        spend(id);
        return nodes.get(key(id))!;
      });
    const profileNodes = [...nodes.values()].filter((n) => n.element.metaclass === 'Profile');
    const scopes = expandedProfileImports(profileNodes, {
      catalog,
      refs,
      children,
      owner,
      spend,
      libraryResources: new Set([library.metamodel.uri, library.primitives.resource.uri]),
      cycle: ({ declaration, field }) =>
        fail(
          declaration,
          field,
          'unsupported-profile-import-cycle',
          'Expanded Profile visibility requires an acyclic graph of declared imports and nested Profiles.',
          'unsupported-capability',
        ),
    });
    const profiles: NativeProfileInfo<true>[] = [],
      namespaces = new Set<string>();
    const declared = new Map<string, NativeProfileExtensionBinding>();
    const definitions = profileNodes.map((profile) => {
      spend(profile.identity);
      const namespace = text(profile, 'URI') ?? '',
        name = text(profile, 'name') ?? '';
      if (!semanticResourceUriSchema.safeParse(namespace).success)
        fail(profile, 'URI', 'profile-namespace-required', 'Use a stable absolute Profile URI.');
      if (!name) fail(profile, 'name', 'profile-name-required', 'Use a nonempty Profile name.');
      if (namespaces.has(namespace))
        fail(
          profile,
          'URI',
          'profile-namespace-collision',
          'Distinct Profile definitions require distinct namespaces.',
        );
      namespaces.add(namespace);
      const parent = owner(profile);
      if (parent && !catalog.isSubtypeOf(parent.element.metaclass, 'Package'))
        fail(
          profile,
          'nestingPackage',
          'profile-nesting-package',
          'A nested Profile must have an actual Package or Profile owner.',
        );
      const descendants = children(profile).filter((n) => n.element.metaclass !== 'Profile');
      for (let i = 0; i < descendants.length; i++) descendants.push(...children(descendants[i]!));
      const allowed = new Set([
        'Stereotype',
        'Generalization',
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
      for (const n of descendants) {
        if (
          !allowed.has(n.element.metaclass) ||
          ['ownedRule', 'ownedOperation', 'ownedBehavior', 'icon'].some(
            (p) => n.element.properties[p]?.length,
          )
        )
          fail(
            n,
            '',
            'unsupported-profile-feature',
            'Profile-owned executable/structured/icon constructs remain outside this subset.',
            'unsupported-capability',
          );
      }
      const metamodels = refs(profile, 'metamodelReference').flatMap((n) => refs(n, 'importedPackage'));
      if (
        !metamodels.some(
          (n) =>
            n.identity.resource === library.metamodel.uri &&
            n.identity.ref === '_0' &&
            text(n, 'URI') === catalog.definition('_0').facts!.URI,
        )
      )
        fail(
          profile,
          'metamodelReference',
          'profile-metamodel-binding',
          'Explicitly import the pinned native metamodel Package.',
        );
      const packages = refs(profile, 'packageImport').flatMap((n) => refs(n, 'importedPackage'));
      if (
        !packages.some(
          (n) =>
            n.identity.resource === library.primitives.resource.uri &&
            n.identity.ref === '_0' &&
            text(n, 'URI') === library.primitives.packageUri,
        )
      )
        fail(
          profile,
          'packageImport',
          'profile-primitive-binding',
          'Explicitly import the pinned dated PrimitiveTypes Package.',
        );
      const metaclasses = refs(profile, 'metaclassReference').flatMap((n) => refs(n, 'importedElement'));
      const stereotypes = descendants.filter((n) => n.element.metaclass === 'Stereotype'),
        enumerations = descendants.filter((n) => n.element.metaclass === 'Enumeration');
      const names = new Set<string>();
      for (const n of [...stereotypes, ...enumerations]) {
        if (!owns(n, profile))
          fail(
            n,
            'owner',
            'unsupported-profile-feature',
            'A Profile classifier must belong directly to its defining Profile.',
            'unsupported-capability',
          );
        const label = text(n, 'name');
        if (!label) fail(n, 'name', 'profile-classifier-name', 'A profile classifier requires a name.');
        if (names.has(label!))
          fail(
            n,
            'name',
            'profile-classifier-name-collision',
            'Distinct classifiers in one Profile need distinct names.',
          );
        names.add(label!);
      }
      for (const extension of descendants.filter((n) => n.element.metaclass === 'Extension')) {
        const ends = refs(extension, 'ownedEnd'),
          members = refs(extension, 'memberEnd'),
          end = ends[0],
          base = members.find((n) => !ends.some((e) => key(e.identity) === key(n.identity)));
        if (ends.length !== 1 || members.length !== 2 || !end || !base)
          fail(
            extension,
            'memberEnd',
            'profile-extension-ends',
            'An Extension requires one owned ExtensionEnd and one base Property.',
          );
        const typed = refs(end!, 'type'),
          s = typed[0];
        if (
          typed.length !== 1 ||
          !s ||
          s.element.metaclass !== 'Stereotype' ||
          !stereotypes.some((n) => key(n.identity) === key(s.identity))
        )
          fail(
            extension,
            'ownedEnd',
            'profile-extension-stereotype',
            'The ExtensionEnd must name a Stereotype of its actual Profile.',
          );
        if (
          end!.element.metaclass !== 'ExtensionEnd' ||
          base!.element.metaclass !== 'Property' ||
          !owns(end!, extension) ||
          !owns(base!, s!) ||
          !owns(extension, profile)
        )
          fail(
            extension,
            'ownedEnd',
            'profile-extension-ownership',
            'Preserve native Extension/end/base/Stereotype ownership.',
          );
        const types = refs(base!, 'type'),
          type = types[0],
          target = type?.identity.ref as NativeExpandedProfileTarget;
        if (
          type?.identity.resource === library.metamodel.uri &&
          catalog.definitions(type.identity.ref).some((d) => d.kind === 'Class') &&
          !nativeExpandedProfileTargets.includes(target)
        )
          fail(
            base,
            'type',
            'unsupported-profile-target',
            'This native metaclass is outside the finite expanded Extension target allowlist.',
            'unsupported-capability',
          );
        if (
          !type ||
          types.length !== 1 ||
          type.identity.resource !== library.metamodel.uri ||
          !nativeExpandedProfileTargets.includes(target) ||
          type.element.metaclass !== 'Class' ||
          text(type, 'name') !== catalog.metaclass(target).facts!.name ||
          owner(type)?.identity.resource !== library.metamodel.uri ||
          owner(type)?.identity.ref !== catalog.metaclass(target).owner ||
          !metaclasses.some((m) => key(m.identity) === key(type.identity))
        )
          fail(
            base,
            'type',
            'profile-base-metaclass',
            'Use an explicitly imported pinned metaclass from the expanded Extension target allowlist.',
          );
        if (text(base!, 'name') !== 'base_' + target)
          fail(
            base,
            'name',
            'profile-base-name',
            'The native base Property name must be base_' + target + '.',
          );
        if (end!.element.properties.aggregation?.[0] !== 'composite')
          fail(end, 'aggregation', 'ExtensionEnd-aggregation', 'ExtensionEnd aggregation must be composite.');
        const interval = multiplicity.multiplicity(end!.identity),
          bound = multiplicity.multiplicity(base!.identity);
        if (interval.upper !== '1' || !['0', '1'].includes(interval.lower))
          fail(
            end,
            'lowerValue',
            'ExtensionEnd-multiplicity',
            'An ExtensionEnd has effective bounds0..1or1..1.',
          );
        if (
          extension.element.properties.isRequired?.[0] !== undefined &&
          extension.element.properties.isRequired[0] !== (interval.lower === '1')
        )
          fail(
            extension,
            'isRequired',
            'profile-required-mismatch',
            'Stored required status disagrees with the native lower bound.',
          );
        if (bound.upper !== '1')
          fail(
            base,
            'upperValue',
            'Stereotype-base_property_upper_bound',
            'The native base Property upper bound is1.',
          );
        declared.set(key(base!.identity), {
          extension: extension.identity,
          extensionEnd: end!.identity,
          baseProperty: base!.identity,
          declaringStereotype: s!.identity,
          target,
          required: interval.lower === '1',
        });
      }
      return { profile, namespace, name, descendants, stereotypes, enumerations };
    });
    const canonical = (records: readonly Node[]) =>
      [...records]
        .sort((a, b) => key(a.identity).localeCompare(key(b.identity)))
        .map((n) => {
          spend(n.identity);
          return {
            identity: n.identity,
            metaclass: n.element.metaclass,
            properties: Object.fromEntries(
              Object.entries(n.element.properties)
                .sort(([a], [b]) => a.localeCompare(b))
                .map(([p, values]) => [
                  p,
                  values.map((v) => {
                    spend(n.identity);
                    return v && typeof v === 'object' && 'ref' in v
                      ? { ref: v.ref, resource: v.resource ?? n.identity.resource }
                      : v;
                  }),
                ]),
            ),
          };
        });
    const byIdentity = new Map(definitions.map((d) => [key(d.profile.identity), d]));
    for (const { profile, namespace, name, descendants, stereotypes, enumerations } of definitions) {
      const scope = scopes.get(key(profile.identity))!;
      const members = scope.members
        .filter((n) => n.kind === 'Stereotype')
        .map(({ name, identity, visibility }) => ({
          name,
          identity,
          visibility,
        }));
      const qualified = new Map(members.map((m) => [key(m.identity), m.identity]));
      const relatedProfiles = scope.members.filter((m) => m.kind === 'Profile').map((m) => m.identity);
      const seen = new Set<string>();
      for (const related of relatedProfiles) {
        const id = key(related);
        if (seen.has(id)) continue;
        seen.add(id);
        for (const member of scopes.get(key(related))!.members) {
          spend(member.identity);
          if (member.visibility !== 'public') continue;
          if (member.kind === 'Stereotype') qualified.set(key(member.identity), member.identity);
          else relatedProfiles.push(member.identity);
        }
      }
      const expanded: NativeExpandedStereotypeDefinition[] = [];
      for (const s of stereotypes) {
        if (
          s.element.properties.visibility?.[0] !== undefined &&
          !['public', 'private'].includes(text(s, 'visibility')!)
        )
          fail(
            s,
            'visibility',
            'unsupported-profile-feature',
            'Expanded Package member visibility supports public or private Stereotypes.',
            'unsupported-capability',
          );
        const inheritance = rows.get(key(s.identity))!;
        if (inheritance.parents.some((id) => !qualified.has(key(id))))
          fail(
            s,
            'generalization',
            'unsupported-profile-feature',
            'A direct Stereotype parent must resolve in the declared qualified Profile scope.',
            'unsupported-capability',
          );
        // UML 2.5.1 §12.3.3.6 permits Extensions to multiple metaclasses.
        // Inherited roles retain the identity of their declaring Stereotype.
        const extensions = inheritance.attributes.flatMap((a) => {
          const e = declared.get(key(a.property));
          return e ? [e] : [];
        });
        const direct = inheritance.declaredAttributes.filter((id) => !declared.has(key(id)));
        const ownNames = new Set<string>();
        for (const id of direct) {
          const n = nodes.get(key(id))!,
            label = text(n, 'name');
          if (label && ownNames.has(label))
            fail(
              n,
              'name',
              'Namespace-members_distinguishable',
              'Distinct directly owned Property members have the same native name.',
            );
          if (label) ownNames.add(label);
        }
        // UML 2.5.1 §12.4.9.6 sets the multiplicity per candidate base
        // role. Applications select one active role from this definition.
        for (const e of extensions) {
          spend(e.baseProperty);
          const bounds = multiplicity.multiplicity(e.baseProperty),
            expected = new Set(extensions.map((binding) => binding.target)).size === 1 ? '1' : '0';
          if (bounds.lower !== expected)
            fail(
              nodes.get(key(e.baseProperty)),
              'lowerValue',
              expected === '1'
                ? 'Stereotype-base_property_multiplicity_single_extension'
                : 'Stereotype-base_property_multiplicity_multiple_extension',
              'The effective base Property lower bound disagrees with the number of inherited/declared Extensions.',
            );
        }
        expanded.push({
          identity: s.identity,
          name: text(s, 'name')!,
          profile: profile.identity,
          isAbstract: inheritance.isAbstract,
          tags: direct,
          effectiveTags: inheritance.attributes
            .filter((a) => !declared.has(key(a.property)))
            .map((a) => a.property),
          extensions,
          inheritance,
        });
      }
      const ownDefinition = canonical([profile, ...descendants]);
      const imports =
        scope.dependencies.size || members.some((m) => m.visibility === 'private')
          ? {
              members,
              qualifiedStereotypes: [...qualified.values()],
              coappliedProfiles: [...scope.profiles.values()],
            }
          : undefined;
      const dependencyNodes = [...scope.dependencies.values()].flatMap((node) => {
        const defining = byIdentity.get(key(node.identity));
        return defining
          ? [node, ...defining.descendants]
          : [node, ...refs(node, 'elementImport'), ...refs(node, 'packageImport')];
      });
      const hashed = dependencyNodes.length
        ? { ownDefinition, dependencies: canonical(dependencyNodes) }
        : ownDefinition;
      profiles.push({
        identity: profile.identity,
        namespace,
        name,
        definitionHash: createHash('sha256').update(JSON.stringify(hashed)).digest('hex'),
        stereotypes: expanded,
        enumerations: enumerations.map((n) => n.identity),
        ...(imports ? { importScope: imports } : {}),
      });
    }
    this.#profiles = immutableData(profiles);
    Object.freeze(this);
  }
  profiles(): readonly NativeProfileInfo<true>[] {
    this.#consumeIndexWork?.();
    return this.#profiles;
  }
}
