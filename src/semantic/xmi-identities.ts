import { createHash } from 'node:crypto';
import type { Element } from '@xmldom/xmldom';
import { z } from 'zod';
import { immutableData } from './immutable.js';
import type { UmlModelIdentity } from './ownership.js';
import {
  nativeXmiProfileInfo,
  type NativeXmiLimits,
  type NativeXmiOrigin,
  type NativeXmiResource,
} from './xmi-types.js';
import { isNativeXmlId } from './xmi-values.js';
import { childElements, parseNativeXml, trimXmlWhitespace, xmiError, xmlSource } from './xmi-xml.js';

/** Explicit identity reconciliation from XMI ptc/2014-09-21 §§7.6.1 and 7.10. */
export interface NativeXmiIdentityOptions {
  readonly version: 1;
  readonly reconcileUuids: true;
  readonly anonymousContained?: true;
  readonly maxSteps?: number;
}
interface NativeXmiIdentityDefinitionBase {
  readonly identity: UmlModelIdentity;
  readonly documentUri: string;
  readonly uuid?: string;
  readonly source: NativeXmiOrigin['source'];
}
export type NativeXmiIdentityDefinition = NativeXmiIdentityDefinitionBase &
  (
    | { readonly kind: 'xml-id'; readonly xmlId: string }
    | {
        readonly kind: 'synthetic';
        readonly syntheticPath: string;
        readonly parent: UmlModelIdentity;
        readonly property: string;
      }
  );
export interface NativeXmiIdentityReport {
  readonly format: 'inkstick.native-xmi-identities';
  readonly version: 1;
  readonly resources: readonly {
    readonly uri: string;
    readonly documentUri: string;
    readonly xmlSha256: string;
  }[];
  readonly definitions: readonly NativeXmiIdentityDefinition[];
  readonly uuidReferences: readonly {
    readonly uuid: string;
    readonly target: UmlModelIdentity;
    readonly resourceUri: string;
    readonly source: NativeXmiOrigin['source'];
  }[];
  readonly work: { readonly limit: number; readonly used: number };
  readonly fullAspectReconciliation: false;
}

const capabilities = immutableData({
  format: 'inkstick.native-xmi-identity-capabilities',
  version: 1,
  profile: nativeXmiProfileInfo.id,
  explicitImportOption: 'identities',
  uniqueUuidReconciliation: true,
  scopedXmlIds: true,
  uuidLinks: 'supplied-document-single-uuid-xpointer',
  anonymousDefinitions: true,
  anonymousImportOption: 'anonymousContained:true',
  profileInstanceUuidAttributes: false,
  uuidExport: false,
  fullAspectReconciliation: false,
  fullInterchangeConformance: false,
  defaultMaxSteps: 1000000,
} as const);
export const getNativeXmiIdentityCapabilities = () => capabilities;
export const nativeXmiIdentityOptionsSchema = z.strictObject({
  version: z.literal(1),
  reconcileUuids: z.literal(true),
  anonymousContained: z.literal(true).optional(),
  maxSteps: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
});
export function parseNativeXmiIdentityOptions(input: unknown): NativeXmiIdentityOptions {
  const parsed = nativeXmiIdentityOptionsSchema.safeParse(input);
  if (!parsed.success)
    xmiError(
      'malformed-transport',
      'invalid-xmi-identity-options',
      'Select identity version1,reconcileUuids:true and an optional positive safe-integer maxSteps.',
      '/options/identities',
    );
  return immutableData(parsed.data);
}
const XMI = nativeXmiProfileInfo.xmiNamespace;
type ParsedXml = ReturnType<typeof parseNativeXml>;
interface Claim {
  resource: NativeXmiResource;
  element: Element;
  xmlId?: string;
  uuid: string;
}

/** Internal request owner. Parsing is shared with the codec; no linked reads occur. */
export class NativeXmiIdentityIndex {
  readonly documents = new Map<string, ParsedXml>();
  readonly #resources: readonly NativeXmiResource[];
  readonly #claims = new Map<string, Claim>();
  readonly #definitions: NativeXmiIdentityDefinition[] = [];
  readonly #defined = new Map<Element, NativeXmiIdentityDefinition>();
  readonly #references: NativeXmiIdentityReport['uuidReferences'][number][] = [];
  readonly #anonymous: boolean;
  readonly #paths = new Map<Element, string>();
  readonly #xmlIds = new Map<string, Set<string>>();
  readonly #allocations = new Map<Element, { id: string; parent: UmlModelIdentity; property: string }>();
  readonly #syntheticPaths = new Map<string, string>();
  readonly #limit: number;
  #used = 0;
  constructor(
    resources: readonly NativeXmiResource[],
    limits: NativeXmiLimits,
    options: NativeXmiIdentityOptions,
  ) {
    const parsed = parseNativeXmiIdentityOptions(options);
    this.#limit = parsed.maxSteps ?? capabilities.defaultMaxSteps;
    this.#anonymous = parsed.anonymousContained === true;
    this.#resources = resources;
    for (const resource of resources) {
      this.#spend();
      const xml = parseNativeXml(resource.xml, resource.sourceName ?? resource.documentUri, limits);
      this.documents.set(resource.uri, xml);
      const ids = new Set<string>(),
        stack = [{ element: xml.document.documentElement!, path: '/' }];
      this.#xmlIds.set(resource.uri, ids);
      while (stack.length) {
        const { element, path } = stack.pop()!;
        this.#spend(resource, element);
        // Vendor XML remains passive, including any lookalike IDs or UUIDs.
        if (element.namespaceURI === XMI && element.localName === 'Extension') continue;
        if (this.#anonymous) {
          this.#spend(resource, element);
          this.#paths.set(element, path);
        }
        for (const _attribute of Array.from(element.attributes)) this.#spend(resource, element);
        const rawId = element.getAttributeNS(XMI, 'id');
        const xmlId = rawId === null ? undefined : trimXmlWhitespace(rawId);
        if (xmlId !== undefined) {
          if (!isNativeXmlId(xmlId))
            this.#fail(
              resource,
              element,
              'malformed-transport',
              'invalid-xmi-id',
              'An explicit XML ID must be nonempty and valid.',
            );
          if (ids.has(xmlId))
            this.#fail(
              resource,
              element,
              'malformed-transport',
              'duplicate-xmi-id',
              'An XML ID is defined twice in one resource.',
            );
          ids.add(xmlId);
        }
        const uuid = element.getAttributeNS(XMI, 'uuid');
        if (uuid !== null) {
          this.#spend(resource, element);
          if (!trimXmlWhitespace(uuid))
            this.#fail(
              resource,
              element,
              'invalid-model',
              'empty-xmi-uuid',
              'The selected unique-UUID subset requires a nonempty UUID string.',
            );
          if (xmlId === undefined && !this.#anonymous)
            this.#fail(
              resource,
              element,
              'unsupported-capability',
              'xmi-uuid-id-required',
              'UUID reconciliation currently requires an explicit scoped xmi:id on each definition.',
            );
          if (this.#claims.has(uuid))
            this.#fail(
              resource,
              element,
              'invalid-model',
              'duplicate-xmi-uuid',
              'A UUID is claimed more than once across supplied resources;aspect merging is outside the selected unique-claim subset.',
            );
          this.#claims.set(uuid, { resource, element, xmlId, uuid });
        }
        const children = childElements(element);
        for (let i = children.length - 1; i >= 0; i--)
          stack.push({ element: children[i]!, path: this.#anonymous ? path + i + '/' : '' });
      }
    }
  }
  #source(resource: NativeXmiResource, element: Element) {
    return xmlSource(
      resource.xml,
      resource.sourceName ?? resource.documentUri,
      this.documents.get(resource.uri)!.spans.get(element)!.start,
    );
  }
  #fail(
    resource: NativeXmiResource,
    element: Element,
    category: Parameters<typeof xmiError>[0],
    code: string,
    message: string,
  ): never {
    return xmiError(
      category,
      code,
      message,
      '',
      this.#source(resource, element),
      element.getAttributeNS(XMI, 'id') ?? undefined,
      resource.uri,
    );
  }
  #spend(resource?: NativeXmiResource, element?: Element) {
    if (this.#used >= this.#limit)
      xmiError(
        'inconclusive',
        'xmi-identity-work-limit',
        'The shared identity-work allowance was exhausted;no imported result is published.',
        '/options/identities/maxSteps',
        resource && element ? this.#source(resource, element) : undefined,
        undefined,
        resource?.uri,
      );
    this.#used++;
  }
  definition(resource: NativeXmiResource, element: Element, identity: UmlModelIdentity) {
    this.#spend(resource, element);
    const uuid = element.getAttributeNS(XMI, 'uuid');
    const rawId = element.getAttributeNS(XMI, 'id'),
      allocated = this.#allocations.get(element);
    if (rawId === null && !allocated)
      this.#fail(
        resource,
        element,
        'unsupported-capability',
        'anonymous-xmi-definition-unavailable',
        'Only contained concrete model definitions can allocate synthetic identities.',
      );
    const definition: NativeXmiIdentityDefinition = {
      identity,
      documentUri: resource.documentUri,
      ...(rawId === null
        ? {
            kind: 'synthetic' as const,
            syntheticPath: this.#paths.get(element)!,
            parent: allocated!.parent,
            property: allocated!.property,
          }
        : { kind: 'xml-id' as const, xmlId: trimXmlWhitespace(rawId) }),
      ...(uuid === null ? {} : { uuid }),
      source: this.#source(resource, element),
    };
    this.#definitions.push(definition);
    this.#defined.set(element, definition);
  }
  #syntheticId(resource: NativeXmiResource, element: Element): string {
    const path = this.#paths.get(element);
    if (!this.#anonymous || path === undefined)
      return this.#fail(
        resource,
        element,
        'unsupported-capability',
        'anonymous-xmi-definition-unavailable',
        'Select anonymousContained:true for contained concrete definitions.',
      );
    const id = '_inkstick_anon_' + createHash('sha256').update(path).digest('hex');
    if (this.#xmlIds.get(resource.uri)!.has(id))
      return this.#fail(
        resource,
        element,
        'invalid-model',
        'anonymous-xmi-id-collision',
        'A deterministic synthetic identity collides with a declared XMLID;change the explicit source identity instead of guessing an alias.',
      );
    const key = JSON.stringify([resource.uri, id]),
      prior = this.#syntheticPaths.get(key);
    if (prior !== undefined && prior !== path)
      return this.#fail(
        resource,
        element,
        'invalid-model',
        'anonymous-xmi-id-collision',
        'Distinct anonymous source paths produced one identity;no ambiguous model is published.',
      );
    this.#syntheticPaths.set(key, path);
    return id;
  }
  get anonymousContained() {
    return this.#anonymous;
  }
  anonymousId(
    resource: NativeXmiResource,
    element: Element,
    parent: UmlModelIdentity,
    property: string,
  ): string {
    this.#spend(resource, element);
    const id = this.#syntheticId(resource, element);
    this.#allocations.set(element, { id, parent, property });
    return id;
  }
  xmlReference(resource: NativeXmiResource, element: Element, target: NativeXmiResource, id: string) {
    if (this.#anonymous && id.startsWith('_inkstick_anon_') && !this.#xmlIds.get(target.uri)!.has(id))
      this.#fail(
        resource,
        element,
        'unsupported-capability',
        'synthetic-xmi-id-not-source-address',
        'A generated canonical identity is not a declared source XMLID;use a real unique UUIDor explicit XMLID,never a guessed anonymous target.',
      );
  }
  /** Recognize only the pinned single-UUID selector, never evaluate XPath. */
  uuidFragment(
    resource: NativeXmiResource,
    element: Element,
    target: NativeXmiResource,
    fragment: string,
    mapped: (xmlId: string) => string,
  ): string {
    this.#spend(resource, element);
    const opening = 'xpointer((//*[@',
      closing = '])[1])';
    let uuid: string | undefined;
    if (fragment.startsWith(opening) && fragment.endsWith(closing)) {
      const selector = fragment.slice(opening.length, -closing.length),
        separator = selector.indexOf(':uuid=');
      const prefix = selector.slice(0, separator),
        literal = selector.slice(separator + 6),
        quote = literal[0];
      if (
        separator > 0 &&
        isNativeXmlId(prefix) &&
        (quote === "'" || quote === '"') &&
        literal.endsWith(quote) &&
        literal.length >= 2
      ) {
        const value = literal.slice(1, -1);
        if (!value.includes(quote) && element.lookupNamespaceURI(prefix) === XMI) uuid = value;
      }
    }
    if (uuid === undefined)
      return this.#fail(
        resource,
        element,
        'unsupported-capability',
        'unsupported-xmi-fragment',
        'The explicit identity mode supports only a namespace-bound single-UUID XPointer selector;arbitrary pointers are not evaluated.',
      );
    const claim = this.#claims.get(uuid);
    if (!claim || claim.resource.uri !== target.uri)
      return this.#fail(
        resource,
        element,
        'unresolved-resource',
        'xmi-uuid-unresolved',
        'The requested UUID has no unique definition in the explicitly addressed supplied document.',
      );
    const targetId = claim.xmlId ?? this.#syntheticId(claim.resource, claim.element);
    this.#references.push({
      uuid,
      target: {
        resource: target.uri,
        ref: claim.xmlId === undefined ? targetId : mapped(targetId),
      },
      resourceUri: resource.uri,
      source: this.#source(resource, element),
    });
    return targetId;
  }
  report(): NativeXmiIdentityReport {
    for (const claim of this.#claims.values()) {
      this.#spend(claim.resource, claim.element);
      if (!this.#defined.has(claim.element))
        this.#fail(
          claim.resource,
          claim.element,
          'unsupported-capability',
          'xmi-uuid-definition-required',
          'A UUID claim must belong to an implemented object definition.',
        );
    }
    const resources = this.#resources.map((resource) => {
      this.#spend();
      return {
        uri: resource.uri,
        documentUri: resource.documentUri,
        xmlSha256: createHash('sha256').update(resource.xml).digest('hex'),
      };
    });
    this.#spend();
    return immutableData({
      format: 'inkstick.native-xmi-identities',
      version: 1,
      resources,
      definitions: this.#definitions,
      uuidReferences: this.#references,
      work: { limit: this.#limit, used: this.#used },
      fullAspectReconciliation: false,
    });
  }
}
