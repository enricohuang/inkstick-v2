import type { Element } from '@xmldom/xmldom';
import type { XmlWriter } from '../export/xml.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { NativeProfileIndex, nativeStereotypeExtensions, nativeStereotypeTags } from './profiles.js';
import { profileXmiWork, type NativeProfileXmiWork } from './profile-xmi-work.js';
import { NativeProfileTagIndex, type NativeTagDefinition } from './profile-tags.js';
import { nativeRealValueKey } from './properties.js';
import {
  parseUmlModelJson,
  SemanticReferenceIndex,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelAtom,
  type UmlModelDocument,
  type UmlModelReference,
  type UmlProfileIdentity,
  type UmlStereotypeApplication,
} from './resources.js';
import type { NativeXmiExportOptions, NativeXmiOrigin, NativeXmiPreservation } from './xmi-types.js';
import { binary64Real, exactBinary64, isNativeXmlId } from './xmi-values.js';
import { childElements, trimXmlWhitespace, xmiError } from './xmi-xml.js';

const XMI = 'http://www.omg.org/spec/XMI/20131001',
  XSI = 'http://www.w3.org/2001/XMLSchema-instance',
  XMLNS = 'http://www.w3.org/2000/xmlns/',
  XML = 'http://www.w3.org/XML/1998/namespace';
const key = (id: UmlProfileIdentity) => JSON.stringify([id.resource, id.ref]);
const atomText = (atom: UmlModelAtom): string =>
  typeof atom === 'string'
    ? atom
    : typeof atom === 'boolean'
      ? atom
        ? 'true'
        : 'false'
      : 'integer' in atom
        ? atom.integer
        : 'real' in atom
          ? atom.real
          : 'unlimited' in atom
            ? '*'
            : xmiError('invalid-model', 'profile-xmi-scalar', 'A primitive tag cannot contain a reference.');
const name = (value: unknown, path: string): string =>
  typeof value === 'string' && isNativeXmlId(value)
    ? value
    : xmiError(
        'migration-loss',
        'profile-xmi-name',
        'A profile classifier/tag name is not representable as an XML local name.',
        path,
      );
export type ProfileXmiLink = (
  target: UmlProfileIdentity,
  from: string,
) => Readonly<Record<string, string | undefined>>;

/**
 * Stereotype applications are classifier instances in the Profile namespace.
 * OMG UML 2.5.1 §12.3.3.6 names the base Property after its extended metaclass.
 * XMI ptc/2014-09-21 §7.6 supplies the idref and href link representations.
 */
export class NativeProfileXmiWriter {
  readonly index: NativeProfileApplicationIndex;
  readonly namespaces: Record<string, string> = {};
  readonly values: NonNullable<NativeXmiPreservation['profileValues']>[number][] = [];
  #prefixes = new Map<string, string>();
  #references: SemanticReferenceIndex;
  readonly #work?: NativeProfileXmiWork;
  #applications: Map<string, ReturnType<NativeProfileApplicationIndex['instances']>[number]>;
  #tags: Map<string, NativeTagDefinition>;
  constructor(
    readonly document: UmlModelDocument,
    readonly options: NativeXmiExportOptions,
    readonly diagnostics: SemanticDiagnostic[],
    context?: { readonly index?: NativeProfileApplicationIndex; readonly work?: NativeProfileXmiWork },
  ) {
    this.#work =
      context?.work ?? profileXmiWork(document.profileData?.version === 2, options.maxProfileSteps);
    this.index =
      context?.index ??
      new NativeProfileApplicationIndex(document, {
        maxSteps: this.#work?.maxSteps,
        consumeWork: this.#work?.spend,
      });
    this.index.assertApplications();
    this.#references = new SemanticReferenceIndex(document);
    this.#applications = new Map(
      this.index.instances().map((a) => [key({ resource: a.instance.resource, ref: a.instance.id }), a]),
    );
    this.#tags = new Map(this.index.tags.tags().map((t) => [key(t.property), t]));
    for (const [p, definition] of this.index.definitions.profiles().entries()) {
      if (['http://www.omg.org/spec/UML/20161101', XMI, XSI, XMLNS, XML].includes(definition.namespace))
        xmiError(
          'migration-loss',
          'profile-xmi-namespace',
          'The Profile namespace collides with a native/transport namespace in this XML mapping.',
          '/profileData',
        );
      const prefix = 'p' + p;
      this.#prefixes.set(key(definition.identity), prefix);
      this.namespaces['xmlns:' + prefix] = definition.namespace;
    }
    this.namespaces['xmlns:xsi'] = XSI;
  }
  write(
    resource: string,
    writer: XmlWriter,
    emit: (depth: number, text: string, path?: string) => void,
    xmlId: (id: UmlProfileIdentity) => string,
    link: ProfileXmiLink,
  ): void {
    for (const [i, instance] of (this.document.profileData?.instances ?? []).entries()) {
      if (instance.resource !== resource) continue;
      const application = this.#applications.get(key({ resource: instance.resource, ref: instance.id }))!,
        definition = application.definition;
      const path = `/profileData/instances/${i}`,
        qname = this.#prefixes.get(key(instance.profile))! + ':' + name(definition.name, path),
        identity = { resource: instance.resource, ref: instance.id };
      this.#work?.spend(identity);
      // UML 2.5.1 §12.4.9.6 allows several candidate base Properties with
      // one populated role per application. Carrier v2 names the selected
      // Property. The flat carrier has a single role in its definition.
      const baseIdentity =
        instance.baseProperties?.[0] ?? nativeStereotypeExtensions(definition)[0]!.baseProperty;
      const base = this.#references.resolve(baseIdentity);
      if (!base.ok) throw new Error('Validated base Property unavailable.');
      const baseName = name(base.element.properties.name?.[0], path + '/base'),
        tagNames = new Set([baseName]);
      if (this.#work) {
        const names = new Set([baseName]);
        for (const property of nativeStereotypeTags(definition)) {
          this.#work.spend(property);
          const resolved = this.#references.resolve(property);
          if (!resolved.ok) throw new SemanticDataError([resolved.diagnostic]);
          const field = name(resolved.element.properties.name?.[0], path + '/values');
          if (names.has(field))
            xmiError(
              'migration-loss',
              'profile-xmi-name-collision',
              'Distinct native inherited fields cannot share the default short XML name;canonical identities remain valid.',
              path + '/values',
            );
          names.add(field);
        }
      }
      emit(1, '<' + qname + writer.attributes({ 'xmi:id': xmlId(identity) }, path) + '>', path);
      emit(
        2,
        '<' + baseName + writer.attributes(link(instance.base, resource), path + '/base') + '/>',
        path + '/base',
      );
      for (const [j, entry] of instance.values.entries()) {
        this.#work?.spend(entry.property);
        const tag = this.#tags.get(key(entry.property))!,
          resolved = this.#references.resolve(entry.property);
        if (!resolved.ok) throw new Error('Validated tag Property unavailable.');
        const field = name(resolved.element.properties.name?.[0], path + `/values/${j}/property`),
          fieldPath = path + `/values/${j}/values`;
        if (tagNames.has(field))
          xmiError(
            'invalid-model',
            'profile-xmi-name-collision',
            'A profile field name collides with another tag or the base Property.',
            fieldPath,
          );
        tagNames.add(field);
        let approximation = false;
        if (!entry.values.length) emit(2, '<' + field + ' xsi:nil="true"/>', fieldPath);
        for (const [k, atom] of entry.values.entries()) {
          this.#work?.spend(entry.property);
          const valuePath = fieldPath + '/' + k;
          if (tag.domain.kind === 'reference') {
            const reference = atom as UmlModelReference;
            emit(
              2,
              '<' +
                field +
                writer.attributes(
                  link({ resource: reference.resource ?? resource, ref: reference.ref }, resource),
                  valuePath,
                ) +
                '/>',
              valuePath,
            );
          } else {
            let text: string;
            if (tag.domain.kind === 'enumeration') {
              const literal = this.#references.resolve(atom as UmlModelReference, resource);
              if (!literal.ok) throw new Error('Validated enum literal unavailable.');
              text = literal.element.properties.name?.[0] as string;
              const siblings = this.index.definitions.relations
                .referenceSet(tag.domain.type, 'ownedLiteral')
                .map((id) => {
                  this.#work?.spend(id);
                  return this.#references.resolve(id);
                })
                .filter((r) => r.ok && r.element.properties.name?.[0] === text);
              if (!text || siblings.length !== 1)
                xmiError(
                  'invalid-model',
                  'profile-xmi-enum-name',
                  'Enumeration literal names must identify one owned literal.',
                  valuePath,
                );
            } else {
              text = atomText(atom);
              if (
                tag.domain.name === 'Real' &&
                typeof atom === 'object' &&
                'real' in atom &&
                !exactBinary64(atom.real)
              ) {
                if (this.options.lossMode !== 'allow')
                  xmiError(
                    'migration-loss',
                    'real-binary64-loss',
                    'The exact tag Real is not representable as XSD double.',
                    valuePath,
                    undefined,
                    instance.id,
                    resource,
                  );
                if (binary64Real(atom.real) === undefined)
                  xmiError(
                    'migration-loss',
                    'real-binary64-range',
                    'The tag Real is outside finite XSD double range.',
                    valuePath,
                    undefined,
                    instance.id,
                    resource,
                  );
                approximation = true;
              }
            }
            emit(2, '<' + field + '>' + writer.escape(text, valuePath) + '</' + field + '>', valuePath);
          }
        }
        if (approximation) {
          this.values.push({
            instance: identity,
            property: entry.property,
            values: entry.values,
            reason: 'real-approximation',
          });
          this.diagnostics.push({
            severity: 'warning',
            category: 'migration-loss',
            code: 'real-binary64-approximation',
            message:
              'Primary tag XML denotes a finite double approximation; original exact atoms remain source-bound preservation data.',
            hint: 'Use a binary64-exact Real for lossless primary XML.',
            path: fieldPath,
            resourceUri: resource,
            elementId: instance.id,
            relatedElements: [entry.property],
          });
        } else if (entry.values.some((v) => v && typeof v === 'object' && 'ref' in v))
          this.values.push({
            instance: identity,
            property: entry.property,
            values: entry.values,
            reason: 'reference-spelling',
          });
      }
      emit(1, '</' + qname + '>', path);
    }
  }
}

export interface PendingProfileXmi {
  readonly identity: UmlProfileIdentity;
  readonly element: Element;
  readonly source: NativeXmiOrigin['source'];
  readonly sourceAt: (element: Element) => NativeXmiOrigin['source'];
  readonly reference: (element: Element, idref: string | null, href: string | null) => UmlModelReference;
  readonly identities?: true;
}

/** Resolve dynamic profile QNames only after the native definition graph exists. */
export function importProfileXmi(
  native: UmlModelDocument,
  pending: readonly PendingProfileXmi[],
  preservation: Pick<NativeXmiPreservation, 'profileValues' | 'profileOrder'> | undefined,
  options: {
    readonly expandedProfiles?: boolean;
    readonly work?: NativeProfileXmiWork;
    readonly completeApplications?: boolean;
  } = {},
): {
  model: UmlModelDocument;
  origins: NativeXmiOrigin[];
  diagnostics: SemanticDiagnostic[];
  analysis?: NativeProfileApplicationIndex;
} {
  const expanded = options.expandedProfiles === true,
    work = options.work;
  const definitions = new NativeProfileIndex(native, {
    expandedProfiles: expanded,
    maxSteps: work?.maxSteps,
    consumeWork: work?.spend,
  });
  definitions.assertProfiles();
  const tags = new NativeProfileTagIndex(definitions, { maxSteps: work?.maxSteps, consumeWork: work?.spend });
  tags.assertTags();
  type MutableInstance = Omit<UmlStereotypeApplication, 'values'> & {
    values: { property: UmlProfileIdentity; values: UmlModelAtom[] }[];
  };
  const references = new SemanticReferenceIndex(native),
    origins: NativeXmiOrigin[] = [],
    instances: MutableInstance[] = [],
    diagnostics: SemanticDiagnostic[] = [];
  const qualified = (r: UmlModelReference, from: string) => ({ resource: r.resource ?? from, ref: r.ref });
  const profiles = definitions.profiles(),
    tagDefinitions = new Map(tags.tags().map((t) => [key(t.property), t]));
  const bindings = native.resources.flatMap((r) =>
    r.elements
      .filter((e) => e.metaclass === 'ProfileApplication')
      .map((e) => {
        const identity = { resource: r.uri, ref: e.id },
          profile = definitions.relations.referenceSet(identity, 'appliedProfile')[0],
          definition = profiles.find((p) => profile && key(p.identity) === key(profile));
        if (!definition)
          xmiError(
            'invalid-model',
            'profile-definition-required',
            'The ProfileApplication must resolve a supported Profile.',
          );
        return {
          application: identity,
          profile: definition.identity,
          definitionHash: definition.definitionHash,
        };
      }),
  );
  for (const object of pending) {
    const e = object.element,
      i = instances.length,
      path = `/profileData/instances/${i}`,
      fail = (at: Element, category: SemanticDiagnostic['category'], code: string, message: string): never =>
        xmiError(
          category,
          code,
          message,
          path,
          object.sourceAt(at),
          object.identity.ref,
          object.identity.resource,
        );
    const profile = profiles.find((p) => p.namespace === e.namespaceURI);
    if (!profile)
      fail(
        e,
        'unsupported-capability',
        profiles.length ? 'profile-namespace-unresolved' : 'unsupported-native-model-namespace',
        'No loaded Profile definition binds the stereotype namespace.',
      );
    const candidates = profile!.stereotypes.filter((s) => s.name === e.localName);
    if (candidates.length !== 1)
      fail(
        e,
        'unresolved-resource',
        'stereotype-classifier-unresolved',
        'The namespace/name must identify exactly one loaded Stereotype.',
      );
    const stereotype = candidates[0]!,
      baseNames = new Map<string, UmlProfileIdentity>();
    work?.spend(object.identity);
    for (const extension of nativeStereotypeExtensions(stereotype)) {
      work?.spend(extension.baseProperty);
      const property = references.resolve(extension.baseProperty);
      if (!property.ok) throw new SemanticDataError([property.diagnostic]);
      const field = property.element.properties.name?.[0] as string;
      if (baseNames.has(field))
        fail(
          e,
          expanded ? 'migration-loss' : 'invalid-model',
          'profile-xmi-name-collision',
          'Distinct effective base Properties share the same default XML name.',
        );
      baseNames.set(field, extension.baseProperty);
    }
    const byName = new Map<string, NativeTagDefinition>();
    for (const property of nativeStereotypeTags(stereotype)) {
      work?.spend(property);
      const node = references.resolve(property);
      if (!node.ok) throw new Error('Validated tag unavailable.');
      const label = node.element.properties.name?.[0] as string;
      if (!label || baseNames.has(label) || byName.has(label))
        fail(
          e,
          expanded ? 'migration-loss' : 'invalid-model',
          'profile-xmi-name-collision',
          'Profile tag names must be distinct from each other and the base Property.',
        );
      byName.set(label, tagDefinitions.get(key(property))!);
    }
    const values = new Map<string, { property: UmlProfileIdentity; values: UmlModelAtom[] }>(),
      nils = new Set<string>();
    let base: UmlProfileIdentity | undefined, baseRole: UmlProfileIdentity | undefined;
    const addOrigin = (suffix: string, at: Element) =>
      origins.push({
        resourceUri: object.identity.resource,
        elementId: object.identity.ref,
        path: path + suffix,
        source: object.sourceAt(at),
      });
    const add = (
      field: string,
      text: string | undefined,
      reference: UmlModelReference | undefined,
      nil: boolean,
      at: Element,
    ) => {
      work?.spend(object.identity);
      // The XML field identifies the selected role, including when two
      // candidate roles could each accept the same element's metaclass.
      if (baseNames.has(field)) {
        if (base || !reference || nil)
          fail(
            at,
            'invalid-model',
            'profile-xmi-base',
            'The stereotype instance requires exactly one native base link.',
          );
        base = qualified(reference!, object.identity.resource);
        baseRole = baseNames.get(field);
        addOrigin('/base', at);
        if (expanded) addOrigin('/baseProperties/0', at);
        return;
      }
      const tag = byName.get(field);
      if (!tag)
        fail(
          at,
          'unsupported-capability',
          'unknown-profile-tag',
          'No declared tag Property has this XML field name.',
        );
      let entry = values.get(field);
      if (!entry) {
        entry = { property: tag!.property, values: [] };
        values.set(field, entry);
      }
      if (nils.has(field) || (nil && entry.values.length))
        fail(
          at,
          'unsupported-capability',
          'nil-collection-unavailable',
          'A nil tag collection cannot be mixed with ordinary values.',
        );
      const row = [...values.keys()].indexOf(field),
        suffix = `/values/${row}/values/${entry.values.length}`;
      addOrigin(suffix, at);
      if (nil) {
        nils.add(field);
        return;
      }
      const domain = tag!.domain;
      if (domain.kind === 'reference') {
        if (!reference)
          fail(at, 'invalid-model', 'profile-xmi-reference', 'A Class/Property tag requires an idref/href.');
        entry.values.push(reference!);
        return;
      }
      if (reference || text === undefined)
        fail(at, 'invalid-model', 'profile-xmi-value', 'The tag requires a primitive or enum lexical value.');
      const scalar = text!,
        trim = trimXmlWhitespace(scalar);
      if (domain.kind === 'enumeration') {
        const literals = definitions.relations
          .referenceSet(domain.type, 'ownedLiteral')
          .map((id) => references.resolve(id))
          .filter((r) => r.ok && r.element.properties.name?.[0] === scalar);
        if (literals.length !== 1)
          fail(
            at,
            'invalid-model',
            'profile-tag-enum-literal',
            'The lexical value must name one literal of the exact profile Enumeration.',
          );
        entry.values.push((literals[0] as Extract<(typeof literals)[number], { ok: true }>).target);
        return;
      }
      if (domain.name === 'String') {
        entry.values.push(scalar);
        return;
      }
      if (domain.name === 'Boolean' && ['true', 'false', '1', '0'].includes(trim)) {
        entry.values.push(trim === 'true' || trim === '1');
        return;
      }
      if (domain.name === 'Integer' && /^[+-]?\d+$/.test(trim)) {
        entry.values.push({ integer: BigInt(trim).toString() });
        return;
      }
      if (domain.name === 'UnlimitedNatural' && (trim === '*' || /^\+?\d+$/.test(trim))) {
        entry.values.push(trim === '*' ? { unlimited: '*' } : { integer: BigInt(trim).toString() });
        return;
      }
      if (domain.name === 'Real' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(trim)) {
        const exact = binary64Real(trim);
        if (exact === undefined)
          fail(at, 'invalid-model', 'xmi-real-range', 'The tag double must denote a finite Real.');
        entry.values.push({ real: exactBinary64(trim) ? trim : exact! });
        return;
      }
      fail(
        at,
        'invalid-model',
        'profile-xmi-value',
        'The tag lexical value does not match its exact primitive domain.',
      );
    };
    addOrigin('', e);
    for (const attribute of Array.from(e.attributes)) {
      if (
        attribute.namespaceURI === XMLNS ||
        (attribute.namespaceURI === XMI &&
          (['id', 'label'].includes(attribute.localName!) ||
            (object.identities && attribute.localName === 'uuid'))) ||
        (attribute.namespaceURI === XML && ['base', 'space'].includes(attribute.localName!))
      )
        continue;
      if (
        (attribute.namespaceURI === XMI || attribute.namespaceURI === XSI) &&
        attribute.localName === 'type'
      ) {
        const parts = trimXmlWhitespace(attribute.value).split(':'),
          prefix = parts.length === 2 ? parts[0]! : null;
        if (
          parts.length > 2 ||
          e.lookupNamespaceURI(prefix) !== profile!.namespace ||
          parts.at(-1) !== stereotype.name
        )
          fail(
            e,
            'invalid-model',
            'conflicting-profile-xmi-type',
            'The stereotype type annotation differs from the namespace object classifier.',
          );
        continue;
      }
      if (attribute.namespaceURI)
        fail(
          e,
          'unsupported-capability',
          'unsupported-profile-xmi-attribute',
          'A profile object has an unsupported namespaced attribute.',
        );
      const field = attribute.name,
        tag = byName.get(field);
      if (baseNames.has(field) || tag?.domain.kind === 'reference') {
        const atoms = trimXmlWhitespace(attribute.value)
          .split(/[ \t\r\n]+/)
          .filter(Boolean);
        for (const atom of atoms) add(field, undefined, object.reference(e, atom, null), false, e);
      } else {
        if (tag && tag.multiplicity.upper !== '1')
          fail(
            e,
            'unsupported-capability',
            'multivalue-primitive-attribute',
            'Multivalued primitive tags require repeated XML elements.',
          );
        add(field, attribute.value, undefined, false, e);
      }
    }
    if (
      Array.from(e.childNodes).some(
        (n) => (n.nodeType === 3 || n.nodeType === 4) && trimXmlWhitespace(n.nodeValue ?? ''),
      )
    )
      fail(
        e,
        'malformed-transport',
        'unexpected-profile-text',
        'Stereotype instances contain property elements, not unmapped text.',
      );
    for (const child of childElements(e)) {
      if (child.namespaceURI && child.namespaceURI !== profile!.namespace)
        fail(
          child,
          'unsupported-capability',
          'unsupported-profile-field-namespace',
          'The field namespace is outside this Profile.',
        );
      const idref = child.getAttributeNS(XMI, 'idref'),
        href = child.getAttribute('href'),
        nil = child.getAttributeNS(XSI, 'nil');
      const linkedHref = object.identities
        ? child.getAttributeNS('http://www.w3.org/1999/xlink', 'href')
        : null;
      if (href !== null && linkedHref !== null)
        fail(child, 'malformed-transport', 'xmi-reference-form', 'Use exactly one href attribute.');
      const actualHref = href ?? linkedHref;
      for (const a of Array.from(child.attributes))
        if (
          a.namespaceURI !== XMLNS &&
          !(a.namespaceURI === XMI && a.localName === 'idref') &&
          !(a.namespaceURI === XSI && a.localName === 'nil') &&
          !(a.namespaceURI === XML && ['base', 'space'].includes(a.localName!)) &&
          !(a.namespaceURI === null && a.name === 'href') &&
          !(
            object.identities &&
            a.namespaceURI === 'http://www.w3.org/1999/xlink' &&
            (a.localName === 'href' || (a.localName === 'type' && a.value === 'simple'))
          )
        )
          fail(
            child,
            'unsupported-capability',
            'unsupported-profile-field-attribute',
            'A profile field has an unsupported transport attribute.',
          );
      if (childElements(child).length)
        fail(
          child,
          'malformed-transport',
          'profile-field-contents',
          'Profile tag fields cannot contain nested object definitions.',
        );
      const isNil = nil === 'true' || nil === '1';
      if (isNil && (idref !== null || actualHref !== null || trimXmlWhitespace(child.textContent ?? '')))
        fail(
          child,
          'malformed-transport',
          'profile-nil-contents',
          'A nil collection cannot carry reference/text values.',
        );
      add(
        child.localName ?? child.tagName,
        idref !== null || actualHref !== null ? undefined : (child.textContent ?? ''),
        idref !== null || actualHref !== null ? object.reference(child, idref, actualHref) : undefined,
        isNil,
        child,
      );
    }
    if (!base)
      fail(e, 'invalid-model', 'profile-xmi-base', 'A stereotype instance has no required native base link.');
    instances.push({
      id: object.identity.ref,
      resource: object.identity.resource,
      profile: profile!.identity,
      definitionHash: profile!.definitionHash,
      stereotype: stereotype.identity,
      base: base!,
      ...(expanded ? { baseProperties: [baseRole!] } : {}),
      values: [...values.values()],
    });
  }
  const primaryRows = new Map(
    instances.map((s) => [key({ resource: s.resource, ref: s.id }), s.values.map((v) => v.property)]),
  );
  let data = { version: (expanded ? 2 : 1) as 1 | 2, bindings, instances };
  const equivalence = (atom: UmlModelAtom, from: string) =>
    atom && typeof atom === 'object' && 'ref' in atom
      ? 'ref:' + key(qualified(atom, from))
      : atom && typeof atom === 'object' && 'real' in atom
        ? 'real:' + nativeRealValueKey(atom.real)
        : JSON.stringify(atom);
  for (const item of preservation?.profileValues ?? []) {
    const instance = data.instances.find(
        (s) => key({ resource: s.resource, ref: s.id }) === key(item.instance),
      ),
      entry = instance?.values.find((v) => key(v.property) === key(item.property)),
      tag = tagDefinitions.get(key(item.property));
    if (!instance || !entry || !tag || entry.values.length !== item.values.length)
      xmiError(
        'malformed-transport',
        'profile-preservation-owner',
        'Profile preservation has no matching primary collection.',
      );
    const expected = item.values.map((atom) =>
      item.reason === 'real-approximation' && atom && typeof atom === 'object' && 'real' in atom
        ? { real: binary64Real(atom.real) ?? '' }
        : atom,
    );
    if (
      (item.reason === 'real-approximation' &&
        (tag!.domain.kind !== 'primitive' || tag!.domain.name !== 'Real')) ||
      (item.reason === 'reference-spelling' && tag!.domain.kind === 'primitive') ||
      !expected.every(
        (v, i) =>
          equivalence(v, item.instance.resource) === equivalence(entry!.values[i]!, item.instance.resource),
      )
    )
      xmiError(
        'malformed-transport',
        'profile-preservation-value',
        'Preserved tag atoms conflict with the primary XML values or declared reason.',
      );
    entry!.values = [...item.values];
    if (item.reason === 'real-approximation')
      diagnostics.push({
        severity: 'warning',
        category: 'migration-loss',
        code: 'real-binary64-approximation',
        message: 'Restored original exact tag Real atoms from explicitly approximate primary XML.',
        hint: 'Use binary64-exact Real values for lossless primary XML.',
        path: '/profileData',
        resourceUri: item.instance.resource,
        elementId: item.instance.ref,
        relatedElements: [item.property],
      });
  }
  if (preservation?.profileOrder) {
    const order = preservation.profileOrder;
    const permutation = <T,>(
      items: readonly T[],
      ids: readonly UmlProfileIdentity[],
      identity: (value: T) => UmlProfileIdentity,
    ): T[] => {
      const map = new Map(items.map((v) => [key(identity(v)), v]));
      if (
        ids.length !== items.length ||
        new Set(ids.map(key)).size !== map.size ||
        ids.some((id) => !map.has(key(id)))
      )
        xmiError(
          'malformed-transport',
          'profile-preservation-order',
          'Profile storage order must be a permutation of actual primary XML identities.',
        );
      return ids.map((id) => map.get(key(id))!);
    };
    data = {
      ...data,
      bindings: permutation(data.bindings, order.bindings, (b) => b.application),
      instances: permutation(data.instances, order.instances, (s) => ({ resource: s.resource, ref: s.id })),
    };
    for (const item of order.tags) {
      const instance = data.instances.find(
        (s) => key({ resource: s.resource, ref: s.id }) === key(item.instance),
      );
      if (!instance)
        xmiError('malformed-transport', 'profile-preservation-order', 'Tag order has no primary instance.');
      instance!.values = permutation(instance!.values, item.properties, (v) => v.property);
    }
  }
  const mappedOrigins = origins.map((origin) => {
    const identity = { resource: origin.resourceUri, ref: origin.elementId },
      index = data.instances.findIndex((s) => key({ resource: s.resource, ref: s.id }) === key(identity));
    let path = origin.path.replace(/^\/profileData\/instances\/\d+/, `/profileData/instances/${index}`);
    const row = /\/values\/(\d+)\//.exec(path);
    if (row) {
      const property = primaryRows.get(key(identity))?.[Number(row[1])],
        at = data.instances[index]?.values.findIndex((v) => property && key(v.property) === key(property));
      if (at !== undefined) path = path.replace(/\/values\/\d+\//, `/values/${at}/`);
    }
    return { ...origin, path };
  });
  const model = parseUmlModelJson({ ...native, profileData: data });
  let analysis: NativeProfileApplicationIndex | undefined;
  try {
    analysis = new NativeProfileApplicationIndex(model, {
      maxSteps: work?.maxSteps,
      consumeWork: work?.spend,
      completeApplications: options.completeApplications,
    });
    analysis.assertApplications();
  } catch (error) {
    if (!(error instanceof SemanticDataError)) throw error;
    throw new SemanticDataError(
      error.diagnostics.map((d) => ({
        ...d,
        source:
          mappedOrigins.find((o) => o.path === d.path)?.source ??
          mappedOrigins.find((o) => o.elementId === d.elementId && o.resourceUri === d.resourceUri)?.source ??
          d.source,
      })),
    );
  }
  return {
    model,
    origins: mappedOrigins,
    diagnostics,
    ...(expanded || options.completeApplications ? { analysis } : {}),
  };
}
