import { getUmlMetamodelCatalog, type MetamodelSource, type SemanticUmlRelease } from './catalog.js';
import { immutableData } from './immutable.js';
import { nativeWorkConsumer } from './native-work.js';
import type { UmlModelIdentity } from './ownership.js';
import { NativeReferenceRelations } from './relations.js';
import { SemanticDataError, SemanticReferenceIndex, type UmlModelDocument, type UmlModelReference, type UmlModelResource } from './resources.js';
import { getNativeStructuralPolicy } from './structural-policy.js';

export const nativePrimitiveTypeNames = immutableData(['Boolean', 'Integer', 'Real', 'String', 'UnlimitedNatural'] as const);
export type NativePrimitiveTypeName = typeof nativePrimitiveTypeNames[number];
export type NativePrimitiveKind = 'boolean' | 'integer' | 'real' | 'string' | 'unlimitedNatural';
const kinds: Readonly<Record<NativePrimitiveTypeName, NativePrimitiveKind>> = Object.freeze({
  Boolean: 'boolean', Integer: 'integer', Real: 'real', String: 'string', UnlimitedNatural: 'unlimitedNatural',
});

export interface NativePrimitiveTypesLibrary {
  readonly umlVersion: SemanticUmlRelease;
  readonly source: MetamodelSource;
  readonly packageUri: string;
  readonly resource: UmlModelResource;
  readonly types: Readonly<Record<NativePrimitiveTypeName, UmlModelIdentity>>;
  readonly fullPrimitiveLibraryConformance: false;
}

/** OMG UML 2.5.1 chapter 21 and annex E.3 define the reusable PrimitiveTypes library. */
export function nativePrimitiveTypesLibrary(umlVersion: SemanticUmlRelease = '2.5.1'): NativePrimitiveTypesLibrary {
  getNativeStructuralPolicy(umlVersion, 'native-primitive-library-policy-unavailable');
  const catalog = getUmlMetamodelCatalog(umlVersion);
  const source = catalog.sources.find(entry => entry.name === 'PrimitiveTypes')!;
  const root = catalog.definition('_0', 'PrimitiveTypes');
  // OMG XMI href examples use HTTP identities. Retrieval and source pinning use HTTPS.
  const uri = source.url.replace(/^https:/, 'http:');
  const packageUri = root.facts!.URI!;
  const types = Object.fromEntries(nativePrimitiveTypeNames.map(ref => [ref, { resource: uri, ref }])) as Record<NativePrimitiveTypeName, UmlModelIdentity>;
  const resource: UmlModelResource = {
    uri,
    elements: [
      { id: root.id, metaclass: 'Package', properties: { name: [root.facts!.name!], URI: [packageUri], packagedElement: nativePrimitiveTypeNames.map(ref => ({ ref })) } },
      ...nativePrimitiveTypeNames.map(id => ({
        id, metaclass: 'PrimitiveType', properties: { name: [catalog.definition(id, 'PrimitiveTypes').facts!.name!] },
      })),
    ],
  };
  return immutableData({ umlVersion, source: { ...source }, packageUri, resource, types, fullPrimitiveLibraryConformance: false });
}

export interface NativePrimitiveDomainBinding {
  readonly type: UmlModelIdentity;
  readonly kind: NativePrimitiveKind;
  readonly package: UmlModelIdentity;
  readonly source: MetamodelSource;
}

const identityKey = (identity: UmlModelIdentity) => JSON.stringify([identity.resource, identity.ref]);

export class NativePrimitiveTypeIndex {
  readonly relations: NativeReferenceRelations;
  readonly document: UmlModelDocument;
  readonly library: NativePrimitiveTypesLibrary;
  readonly #consumeWork?: () => void;
  readonly #references: SemanticReferenceIndex;
  readonly #bindings = new Map<string, NativePrimitiveDomainBinding>();

  constructor(input: UmlModelDocument | NativeReferenceRelations, options: { readonly consumeWork?: () => void } = {}) {
    this.#consumeWork = nativeWorkConsumer(options.consumeWork);
    this.relations = input instanceof NativeReferenceRelations ? input : new NativeReferenceRelations(input, { consumeWork: this.#consumeWork });
    this.document = this.relations.document;
    this.library = nativePrimitiveTypesLibrary(this.document.umlVersion);
    this.#references = new SemanticReferenceIndex(this.document);
    const standardUris = new Set([this.library.resource.uri, this.library.source.url]);
    for (const resource of this.document.resources) {
      this.#consumeWork?.();
      if (!standardUris.has(resource.uri)) continue;
      const elements = new Map<string, UmlModelResource['elements'][number]>();
      for (const element of resource.elements) {
        this.#consumeWork?.();
        elements.set(element.id, element);
      }
      for (const element of elements.values()) {
        this.#consumeWork?.();
        if (element.metaclass !== 'Package' || element.properties.URI?.[0] !== this.library.packageUri) continue;
        const owner = { resource: resource.uri, ref: element.id };
        // Identity includes the dated resource and native package membership.
        // An unrelated PrimitiveType named String has its own value domain.
        const members = new Set(this.relations.referenceSet(owner, 'packagedElement').map(identityKey));
        for (const ref of nativePrimitiveTypeNames) {
          this.#consumeWork?.();
          const type = { resource: resource.uri, ref };
          if (elements.get(ref)?.metaclass !== 'PrimitiveType' || !members.has(identityKey(type))) continue;
          this.#bindings.set(identityKey(type), immutableData({ type, kind: kinds[ref], package: owner, source: this.library.source }));
        }
      }
    }
    Object.freeze(this);
  }

  lookup(reference: UmlModelReference, from?: string): NativePrimitiveDomainBinding | undefined {
    this.#consumeWork?.();
    const resolved = this.#references.resolve(reference, from);
    if (!resolved.ok) throw new SemanticDataError([resolved.diagnostic]);
    return this.#bindings.get(identityKey(resolved.target));
  }
}
