import { nativeIndexWorkConsumer } from './native-work.js';
import { getUmlMetamodelCatalog } from './catalog.js';
import { immutableData } from './immutable.js';
import { NativeMultiplicityIndex, type NativeMultiplicity } from './multiplicity.js';
import { nativeProfileLibraries, nativeProfileTargets } from './profile-library.js';
import {
  nativeExpandedProfileTargets,
  type NativeExpandedProfileTarget,
} from './expanded-profile-library.js';
import { nativePrimitiveTypeNames, type NativePrimitiveTypeName } from './primitive-types.js';
import { nativeRealValueKey } from './properties.js';
import { NativeProfileIndex, nativeProfileDefinitions, nativeStereotypeTags } from './profiles.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type SemanticDiagnostic,
  type UmlModelAtom,
  type UmlModelDocument,
  type UmlProfileIdentity,
  type UmlModelElement,
} from './resources.js';
import { NativeValueSpecificationIndex, type NativeValueQueryName } from './value-specifications.js';

const key = (id: UmlProfileIdentity) => JSON.stringify([id.resource, id.ref]);
export type NativeTagDomain =
  | { readonly kind: 'primitive'; readonly name: NativePrimitiveTypeName; readonly type: UmlProfileIdentity }
  | { readonly kind: 'enumeration'; readonly type: UmlProfileIdentity }
  | {
      readonly kind: 'reference';
      readonly target: NativeExpandedProfileTarget;
      readonly type: UmlProfileIdentity;
    };
export interface NativeTagDefinition {
  readonly property: UmlProfileIdentity;
  readonly stereotype: UmlProfileIdentity;
  readonly domain: NativeTagDomain;
  readonly multiplicity: NativeMultiplicity;
  readonly defaultValues?: readonly UmlModelAtom[];
}
export interface NativeTaggedValues {
  readonly instance: UmlProfileIdentity;
  readonly property: UmlProfileIdentity;
  readonly explicit?: readonly UmlModelAtom[];
  readonly effective: readonly UmlModelAtom[];
  readonly fromDefault: boolean;
  readonly multiplicity: NativeMultiplicity;
}
export interface NativeProfileTagReport {
  readonly status: 'pass-facet' | 'invalid' | 'unsupported' | 'inconclusive';
  readonly tags: number;
  readonly values: readonly NativeTaggedValues[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly fullModelValidation: false;
}
interface Node {
  readonly identity: UmlProfileIdentity;
  readonly element: UmlModelElement;
  readonly path: string;
}

/** Resolve stereotype tag values using UML 2.5.1 §§12.3.3.4 and 12.3.4. */
export class NativeProfileTagIndex {
  readonly definitions: NativeProfileIndex<boolean>;
  readonly document: UmlModelDocument;
  readonly capabilities = immutableData({
    datedPrimitiveDomains: true,
    profileEnumerations: true,
    metaclassReferences: true,
    exactNumericAtoms: true,
    literalDefaults: true,
    explicitVsEffective: true,
    nativeMultiplicity: true,
    nativeCollections: true,
    fullModelValidation: false,
  } as const);
  #consumeIndexWork?: () => void;
  #nodes = new Map<string, Node>();
  #tags = new Map<string, NativeTagDefinition>();
  #values: NativeTaggedValues[] = [];
  #diagnostics: SemanticDiagnostic[] = [];
  constructor(
    input: UmlModelDocument | NativeProfileIndex<boolean>,
    options: {
      readonly maxSteps?: number;
      readonly maxReferenceFacts?: number;
      readonly consumeWork?: (identity: UmlProfileIdentity) => void;
      readonly consumeIndexWork?: () => void;
    } = {},
  ) {
    const consumeIndexWork = nativeIndexWorkConsumer(options.consumeIndexWork);
    this.#consumeIndexWork = consumeIndexWork;
    this.definitions = input instanceof NativeProfileIndex ? input : nativeProfileDefinitions(input, options);
    this.definitions.assertProfiles();
    this.document = this.definitions.document;
    const expanded =
      'expandedProfileDefinitions' in this.definitions.capabilities &&
      this.definitions.capabilities.expandedProfileDefinitions === true;
    const targets = expanded ? nativeExpandedProfileTargets : nativeProfileTargets;
    const catalog = getUmlMetamodelCatalog('2.5.1'),
      library = nativeProfileLibraries(),
      references = new SemanticReferenceIndex(this.document),
      bounds = new NativeMultiplicityIndex(this.document, { consumeWork: consumeIndexWork }),
      maxSteps = options.maxSteps ?? 100000;
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'malformed-transport',
          code: 'profile-tag-work-budget',
          path: '',
          message: 'Tag work budget must be a positive safe integer.',
          hint: 'Supply maxSteps as an explicit positive limit.',
        },
      ]);
    let steps = 0;
    const spend = (identity: UmlProfileIdentity) => {
      consumeIndexWork?.();
      options.consumeWork?.(identity);
      if (++steps > maxSteps)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'inconclusive',
            code: 'profile-tag-work-budget-exhausted',
            path: '/profileData',
            resourceUri: identity.resource,
            elementId: identity.ref,
            message: 'Typed tag analysis exhausted its declared work budget.',
            hint: 'Reduce the definition/value set or increase maxSteps; no partial result was established.',
          },
        ]);
    };
    for (const [ri, r] of this.document.resources.entries())
      for (const [ei, e] of r.elements.entries()) {
        const identity = { resource: r.uri, ref: e.id };
        spend(identity);
        this.#nodes.set(key(identity), { identity, element: e, path: `/resources/${ri}/elements/${ei}` });
      }
    const owner = (n: Node) => this.definitions.ownership.ownerOf(n.identity);
    const refs = (n: Node, p: string) =>
      this.definitions.relations.referenceSet(n.identity, p).map((id) => this.#nodes.get(key(id))!);
    const issue = (
      identity: UmlProfileIdentity,
      property: UmlProfileIdentity,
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
        resourceUri: identity.resource,
        elementId: identity.ref,
        relatedElements: [property],
        hint:
          category === 'unsupported-capability'
            ? expanded
              ? 'Use literal primitive/enum defaults and non-composite primitive/enum/allowlisted metaclass reference domains;excluded valid UML is not malformed.'
              : 'Use literal primitive/enum defaults and non-composite primitive/enum/Class/Property tag domains; excluded valid UML is not malformed.'
            : 'Repair this application/tag Property value or native multiplicity; no coercion or partial publication is performed.',
      });
    const checkedAtom = (
      atom: UmlModelAtom,
      domain: NativeTagDomain,
      from: string,
      identity: UmlProfileIdentity,
      property: UmlProfileIdentity,
      path: string,
    ): UmlModelAtom | undefined => {
      spend(identity);
      const bad = (
        code = 'profile-tag-type',
        message = 'Tagged value does not match the exact declared domain.',
      ) => {
        issue(identity, property, path, code, message);
        return undefined;
      };
      if (domain.kind === 'primitive') {
        switch (domain.name) {
          case 'String':
            return typeof atom === 'string' ? atom : bad();
          case 'Boolean':
            return typeof atom === 'boolean' ? atom : bad();
          case 'Integer':
            return atom && typeof atom === 'object' && 'integer' in atom ? atom : bad();
          case 'Real':
            return atom && typeof atom === 'object' && 'real' in atom ? atom : bad();
          case 'UnlimitedNatural':
            if (atom && typeof atom === 'object' && 'unlimited' in atom) return atom;
            if (atom && typeof atom === 'object' && 'integer' in atom)
              return BigInt(atom.integer) >= 0n
                ? atom
                : bad(
                    'profile-tag-unlimited-natural-domain',
                    'UnlimitedNatural finite values must be nonnegative.',
                  );
            return bad();
        }
      }
      if (!atom || typeof atom !== 'object' || !('ref' in atom)) return bad();
      const resolved = references.resolve(atom, from, { path, elementId: identity.ref });
      if (!resolved.ok) {
        this.#diagnostics.push({
          ...resolved.diagnostic,
          elementId: identity.ref,
          relatedElements: [property],
        });
        return undefined;
      }
      const target = this.#nodes.get(key(resolved.target))!;
      if (domain.kind === 'enumeration')
        return target.element.metaclass === 'EnumerationLiteral' &&
          key(owner(target) ?? { resource: '', ref: '' }) === key(domain.type)
          ? resolved.target
          : bad('profile-tag-enum-literal', 'The literal must belong to the exact profile Enumeration.');
      return catalog.isSubtypeOf(target.element.metaclass, domain.target)
        ? resolved.target
        : bad('profile-tag-reference-type', 'The target does not conform to native ' + domain.target + '.');
    };
    // UML 2.5.1 §8.2.3 gives literals their native values. Query the
    // default ValueSpecification so large integers and decimals stay exact.
    let literals: NativeValueSpecificationIndex | undefined;
    for (const profile of this.definitions.profiles())
      for (const stereotype of profile.stereotypes)
        for (const property of stereotype.tags) {
          spend(property);
          const n = this.#nodes.get(key(property))!,
            path = n.path + '/properties',
            types = refs(n, 'type'),
            type = types[0];
          if (n.element.properties.aggregation?.[0] === 'composite')
            issue(
              property,
              property,
              path + '/aggregation',
              'unsupported-profile-tag',
              'Composite tag values are outside this subset.',
              'unsupported-capability',
            );
          let domain: NativeTagDomain | undefined;
          if (types.length !== 1 || !type)
            issue(
              property,
              property,
              path + '/type',
              'profile-tag-type-required',
              'A tag Property requires exactly one explicit supported Type.',
            );
          else if (
            type.identity.resource === library.primitives.resource.uri &&
            (nativePrimitiveTypeNames as readonly string[]).includes(type.identity.ref) &&
            type.element.metaclass === 'PrimitiveType' &&
            key(owner(type) ?? { resource: '', ref: '' }) ===
              key({ resource: library.primitives.resource.uri, ref: '_0' })
          )
            domain = {
              kind: 'primitive',
              name: type.identity.ref as NativePrimitiveTypeName,
              type: type.identity,
            };
          else if (
            type.element.metaclass === 'Enumeration' &&
            profile.enumerations.some((e) => key(e) === key(type.identity))
          )
            domain = { kind: 'enumeration', type: type.identity };
          else if (
            type.identity.resource === library.metamodel.uri &&
            (targets as readonly string[]).includes(type.identity.ref) &&
            type.element.metaclass === 'Class' &&
            owner(type)?.ref === catalog.metaclass(type.identity.ref).owner &&
            owner(type)?.resource === library.metamodel.uri &&
            (!expanded ||
              type.element.properties.name?.[0] === catalog.metaclass(type.identity.ref).facts!.name)
          )
            domain = {
              kind: 'reference',
              target: type.identity.ref as NativeExpandedProfileTarget,
              type: type.identity,
            };
          else
            issue(
              property,
              property,
              path + '/type',
              'unsupported-profile-tag',
              expanded
                ? 'The tag Type is outside the pinned primitive/profile-enum/finite expanded metaclass reference subset.'
                : 'The tag Type is outside the pinned primitive/profile-enum/Class/Property subset.',
              'unsupported-capability',
            );
          const interval = bounds.inspect(property);
          this.#diagnostics.push(...interval.diagnostics);
          if (!domain || interval.status !== 'computed') continue;
          let defaults: UmlModelAtom[] | undefined;
          const defaultNode = refs(n, 'defaultValue')[0];
          if (defaultNode) {
            spend(property);
            defaults = [];
            const meta = defaultNode.element.metaclass;
            if (domain.kind === 'enumeration' && meta === 'InstanceValue') {
              const literal = refs(defaultNode, 'instance')[0];
              if (literal) {
                const value = checkedAtom(
                  literal.identity,
                  domain,
                  property.resource,
                  property,
                  property,
                  path + '/defaultValue',
                );
                if (value !== undefined) defaults.push(value);
              }
            } else if (domain.kind === 'primitive' && meta === 'Literal' + domain.name) {
              literals ??= new NativeValueSpecificationIndex(this.definitions.relations, {
                maxSteps,
                consumeWork: spend,
                consumeIndexWork,
              });
              const query: NativeValueQueryName = (
                  {
                    String: 'stringValue',
                    Boolean: 'booleanValue',
                    Integer: 'integerValue',
                    Real: 'realValue',
                    UnlimitedNatural: 'unlimitedValue',
                  } as const
                )[domain.name],
                value = literals.query(defaultNode.identity, query).value;
              const atom: UmlModelAtom | undefined =
                value.kind === 'null'
                  ? undefined
                  : value.kind === 'string' || value.kind === 'boolean'
                    ? value.value
                    : value.kind === 'real'
                      ? { real: value.value }
                      : value.kind === 'unlimitedNatural' && value.value === '*'
                        ? { unlimited: '*' }
                        : { integer: value.value };
              if (atom !== undefined) {
                const checked = checkedAtom(
                  atom,
                  domain,
                  property.resource,
                  property,
                  property,
                  path + '/defaultValue',
                );
                if (checked !== undefined) defaults.push(checked);
              }
            } else if (meta.startsWith('Literal'))
              issue(
                property,
                property,
                path + '/defaultValue',
                'profile-tag-default-type',
                'The literal default does not match the tag Type.',
              );
            else
              issue(
                property,
                property,
                path + '/defaultValue',
                'unsupported-profile-default',
                'Only literal primitive/enum defaults are supported.',
                'unsupported-capability',
              );
          }
          this.#tags.set(key(property), {
            property,
            stereotype: stereotype.identity,
            domain,
            multiplicity: interval.multiplicity,
            ...(defaults !== undefined ? { defaultValues: defaults } : {}),
          });
        }
    const tagsByStereotype = new Map<string, NativeTagDefinition[]>(),
      propertiesByStereotype = new Map<string, Set<string>>();
    for (const profile of this.definitions.profiles())
      for (const stereotype of profile.stereotypes) {
        const properties = nativeStereotypeTags(stereotype),
          list = properties
            .map((property) => this.#tags.get(key(property)))
            .filter((tag): tag is NativeTagDefinition => tag !== undefined);
        tagsByStereotype.set(key(stereotype.identity), list);
        if (expanded)
          propertiesByStereotype.set(
            key(stereotype.identity),
            new Set(
              properties.map((property) => {
                spend(property);
                return key(property);
              }),
            ),
          );
      }
    for (const [i, instance] of (this.document.profileData?.instances ?? []).entries()) {
      const identity = { resource: instance.resource, ref: instance.id },
        stored = new Map<string, { values: readonly UmlModelAtom[]; index: number }>();
      spend(identity);
      for (const [j, entry] of instance.values.entries()) {
        spend(identity);
        const tag = this.#tags.get(key(entry.property)),
          path = `/profileData/instances/${i}/values/${j}`;
        if (
          expanded
            ? !propertiesByStereotype.get(key(instance.stereotype))?.has(key(entry.property))
            : !tag ||
              !(tagsByStereotype.get(key(instance.stereotype)) ?? []).some(
                (member) => key(member.property) === key(entry.property),
              )
        )
          issue(
            identity,
            entry.property,
            path + '/property',
            'profile-tag-property',
            'This Property is not a tag of the applied stereotype.',
          );
        if (stored.has(key(entry.property)))
          issue(
            identity,
            entry.property,
            path,
            'profile-tag-repeated-property',
            'A tag Property may have only one explicit value collection.',
          );
        stored.set(key(entry.property), { values: entry.values, index: j });
      }
      for (const tag of tagsByStereotype.get(key(instance.stereotype)) ?? []) {
        spend(identity);
        const explicit = stored.get(key(tag.property)),
          path = `/profileData/instances/${i}` + (explicit ? `/values/${explicit.index}/values` : '/values'),
          // An explicit empty collection is present. It can fail the native
          // lower bound and does not fall back to the declared default.
          raw = explicit?.values ?? tag.defaultValues ?? [],
          effective: UmlModelAtom[] = [];
        for (const [j, atom] of raw.entries()) {
          const value = checkedAtom(
            atom,
            tag.domain,
            explicit ? instance.resource : tag.property.resource,
            identity,
            tag.property,
            path + '/' + j,
          );
          if (value !== undefined) effective.push(value);
        }
        const count = BigInt(raw.length),
          multiplicity = tag.multiplicity;
        if (
          count < BigInt(multiplicity.lower) ||
          (multiplicity.upper !== '*' && count > BigInt(multiplicity.upper))
        )
          issue(
            identity,
            tag.property,
            path,
            'profile-tag-multiplicity',
            'Tag has ' +
              count +
              ' values; native bounds are ' +
              multiplicity.lower +
              '..' +
              multiplicity.upper +
              '.',
          );
        if (multiplicity.isUnique) {
          const seen = new Set<string>();
          for (const atom of effective) {
            spend(identity);
            const value =
              typeof atom === 'object' && 'ref' in atom
                ? 'ref:' + JSON.stringify([atom.resource, atom.ref])
                : typeof atom === 'object' && 'real' in atom
                  ? 'real:' + nativeRealValueKey(atom.real)
                  : JSON.stringify(atom);
            if (seen.has(value))
              issue(
                identity,
                tag.property,
                path,
                'profile-tag-unique',
                'Equal values repeat in a unique tag collection.',
              );
            seen.add(value);
          }
        }
        this.#values.push({
          instance: identity,
          property: tag.property,
          ...(explicit ? { explicit: explicit.values } : {}),
          effective,
          fromDefault: explicit === undefined && tag.defaultValues !== undefined,
          multiplicity,
        });
      }
    }
    immutableData([...this.#tags.values()]);
    immutableData(this.#values);
    immutableData(this.#diagnostics);
    Object.freeze(this);
  }
  inspect(): NativeProfileTagReport {
    this.#consumeIndexWork?.();
    return immutableData({
      status: this.#diagnostics.some((d) => d.category === 'invalid-model')
        ? 'invalid'
        : this.#diagnostics.some((d) => d.category === 'inconclusive')
          ? 'inconclusive'
          : this.#diagnostics.length
            ? 'unsupported'
            : 'pass-facet',
      tags: this.#tags.size,
      values: this.#values,
      diagnostics: this.#diagnostics,
      fullModelValidation: false,
    });
  }
  assertTags(): void {
    if (this.#diagnostics.length) throw new SemanticDataError(this.#diagnostics);
  }
  tags(): readonly NativeTagDefinition[] {
    this.#consumeIndexWork?.();
    this.assertTags();
    return immutableData([...this.#tags.values()]);
  }
  values(instance: UmlProfileIdentity, property?: UmlProfileIdentity): readonly NativeTaggedValues[] {
    this.#consumeIndexWork?.();
    this.assertTags();
    return immutableData(
      this.#values.filter(
        (v) => key(v.instance) === key(instance) && (!property || key(v.property) === key(property)),
      ),
    );
  }
}
