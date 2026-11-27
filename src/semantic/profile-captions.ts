import { nativeStereotypeBaseProperties, nativeStereotypeExtensions, nativeStereotypeTags } from './profiles.js';
import { z } from 'zod';
import { immutableData } from './immutable.js';
import {
  NativeProfileApplicationIndex,
  type NativeStereotypeApplicationInfo,
} from './profile-applications.js';
import {
  semanticResourceUriSchema,
  SemanticDataError,
  SemanticReferenceIndex,
  type UmlModelAtom,
  type UmlModelDocument,
  type UmlProfileIdentity,
} from './resources.js';

const identitySchema = z.strictObject({ resource: semanticResourceUriSchema, ref: z.string().min(1) });
const displaySchema = z.strictObject({
  showStereotypes: z.boolean().optional(),
  qualifiedNames: z.enum(['auto', 'always']).optional(),
  hiddenApplications: z.array(identitySchema).max(8000).optional(),
  taggedValues: z
    .array(z.strictObject({ instance: identitySchema, property: identitySchema }))
    .max(8000)
    .optional(),
});
export type NativeProfileDisplay = z.infer<typeof displaySchema>;
export interface NativeProfileCaptionBinding {
  readonly presentationId: string;
  readonly occurrenceId: string;
  readonly memberKey?: string;
  readonly application: UmlProfileIdentity;
  readonly profile: UmlProfileIdentity;
  readonly stereotype: UmlProfileIdentity;
  readonly base: UmlProfileIdentity;
  readonly label: string;
  readonly tags: readonly {
    readonly property: UmlProfileIdentity;
    readonly values: readonly UmlModelAtom[];
    readonly explicit: boolean;
    readonly fromDefault: boolean;
    readonly label: string;
  }[];
}
const key = (id: UmlProfileIdentity) => JSON.stringify([id.resource, id.ref]);
const pointer = (parts: readonly PropertyKey[]) =>
  '/options/profileDisplay' +
  (parts.length
    ? '/' + parts.map((p) => String(p).replaceAll('~', '~0').replaceAll('/', '~1')).join('/')
    : '');
export function parseNativeProfileDisplay(input: unknown): NativeProfileDisplay {
  const value = input ?? {};
  if (
    value &&
    typeof value === 'object' &&
    ['taggedValues', 'hiddenApplications'].some(
      (p) =>
        Array.isArray((value as Record<string, unknown>)[p]) &&
        ((value as Record<string, unknown>)[p] as unknown[]).length > 8000,
    )
  )
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'inconclusive',
        code: 'profile-caption-selection-limit',
        path: '/options/profileDisplay',
        message: 'Profile caption selection exceeds the existing 8000-item presentation bound.',
        hint: 'Select fewer application/tag identities; the model is unchanged.',
      },
    ]);
  const parsed = displaySchema.safeParse(value);
  if (!parsed.success)
    throw new SemanticDataError(
      parsed.error.issues.map((i) => ({
        severity: 'error',
        category: 'malformed-transport',
        code: 'profile-caption-shape',
        path: pointer(i.path),
        message: i.message,
        hint: 'Use qualified application and tag Property identities with the documented presentation options.',
      })),
    );
  return immutableData(parsed.data);
}

// UML 2.5.1 §12.3.4 puts an applied stereotype above or before its base name,
// permits qualification for collisions and displays selected values as pairs.
// Presentation IDs let a repeated base occurrence share the semantic application.
export class NativeProfileCaptions {
  readonly bindings: NativeProfileCaptionBinding[] = [];
  #index?: NativeProfileApplicationIndex;
  #display: NativeProfileDisplay;
  #references: SemanticReferenceIndex;
  #byBase = new Map<string, NativeStereotypeApplicationInfo[]>();
  #selections = new Map<string, Set<string>>();
  #hidden = new Set<string>();
  constructor(
    document: UmlModelDocument,
    input: unknown,
    options: {
      readonly maxReferenceFacts?: number;
      readonly maxSteps?: number;
      readonly consumeWork?: (identity: UmlProfileIdentity) => void;
    } = {},
  ) {
    this.#display = parseNativeProfileDisplay(input);
    this.#references = new SemanticReferenceIndex(document);
    if (document.profileData) this.#index = new NativeProfileApplicationIndex(document, options);
    this.#index?.assertApplications();
    const instances = new Map(
      this.#index?.instances().map((a) => [key({ resource: a.instance.resource, ref: a.instance.id }), a]) ??
        [],
    );
    const invalid = (identity: UmlProfileIdentity, path: string, code: string, message: string): never => {
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'invalid-model',
          code,
          path,
          resourceUri: identity.resource,
          elementId: identity.ref,
          message,
          hint: 'Select an actual applied stereotype and its owned tag Property; captions never create semantic applications.',
        },
      ]);
    };
    for (const [i, identity] of (this.#display.hiddenApplications ?? []).entries()) {
      if (!instances.has(key(identity)))
        invalid(
          identity,
          pointer(['hiddenApplications', i]),
          'profile-caption-instance',
          'The selected stereotype instance is not loaded.',
        );
      this.#hidden.add(key(identity));
    }
    for (const [i, selection] of (this.#display.taggedValues ?? []).entries()) {
      const instance = instances.get(key(selection.instance)) ??
        invalid(
          selection.instance,
          pointer(['taggedValues', i, 'instance']),
          'profile-caption-instance',
          'The selected stereotype instance is not loaded.',
        );
      if (!nativeStereotypeTags(instance.definition).some((p) => key(p) === key(selection.property)))
        invalid(
          selection.property,
          pointer(['taggedValues', i, 'property']),
          'profile-caption-property',
          'The Property is not a tag of this applied stereotype.',
        );
      const properties = this.#selections.get(key(selection.instance)) ?? new Set<string>();
      if (properties.has(key(selection.property)))
        invalid(
          selection.property,
          pointer(['taggedValues', i]),
          'profile-caption-selection-duplicate',
          'A tag Property is selected twice for the same instance.',
        );
      properties.add(key(selection.property));
      this.#selections.set(key(selection.instance), properties);
    }
    for (const application of instances.values()) {
      const values = this.#byBase.get(key(application.instance.base)) ?? [];
      values.push(application);
      this.#byBase.set(key(application.instance.base), values);
    }
  }
  #format(atom: UmlModelAtom, from: string): string {
    if (typeof atom === 'string') return JSON.stringify(atom);
    if (typeof atom === 'boolean') return String(atom);
    if ('integer' in atom) return atom.integer;
    if ('real' in atom) return atom.real;
    if ('unlimited' in atom) return '*';
    const resolved = this.#references.resolve(atom, from);
    if (!resolved.ok) throw new SemanticDataError([resolved.diagnostic]);
    const name = resolved.element.properties.name?.[0];
    return typeof name === 'string' ? name : resolved.target.resource + '#' + resolved.target.ref;
  }
  captions(
    base: UmlProfileIdentity,
    presentationId: string,
    occurrenceId: string,
    memberKey?: string,
    activeRole?: 'Class' | 'Association',
  ): readonly { readonly name: string; readonly label: string }[] {
    if (!this.#index) return [];
    const result: { name: string; label: string }[] = [],
      profiles = this.#index.definitions.profiles();
    for (const application of this.#byBase.get(key(base)) ?? []) {
      const instance = application.instance,
        identity = { resource: instance.resource, ref: instance.id };
      if (this.#hidden.has(key(identity))) continue;
      if (activeRole) {
        // UML 2.5.1 §12.4.9.5 selects one active base Property per
        // application. On an AssociationClass, that role chooses the glyph.
        const active = nativeStereotypeBaseProperties(
          this.#index.document, application.definition, instance.base, instance.baseProperties,
        );
        const matches = nativeStereotypeExtensions(application.definition)
          .some(extension => extension.target === activeRole && active.some(property => key(property) === key(extension.baseProperty)));
        if (!matches) continue;
      }
      const profile = profiles.find((p) => key(p.identity) === key(instance.profile))!,
        sameName = profiles.flatMap((p) =>
          p.stereotypes
            .filter((s) => s.name === application.definition.name)
            .map((s) => ({ profile: p, stereotype: s })),
        );
      const qualified = this.#display.qualifiedNames === 'always' || sameName.length > 1;
      const profileName =
        sameName.filter((s) => s.profile.name === profile.name).length > 1 ? profile.namespace : profile.name;
      const name = qualified ? profileName + '::' + application.definition.name : application.definition.name;
      // The tag index already resolved defaults, absence and explicit values.
      // Keep those distinctions available to the caller alongside the visible text.
      const selected = this.#selections.get(key(identity)),
        tags = this.#index.tags
          .values(identity)
          .filter((v) => selected?.has(key(v.property)))
          .map((value) => {
            const property = this.#references.resolve(value.property);
            if (!property.ok) throw new SemanticDataError([property.diagnostic]);
            const label =
              (property.element.properties.name?.[0] ?? value.property.ref) +
              ' = ' +
              (value.effective.length === 1
                ? this.#format(value.effective[0]!, identity.resource)
                : '[' + value.effective.map((v) => this.#format(v, identity.resource)).join(', ') + ']');
            return {
              property: value.property,
              values: value.effective,
              explicit: value.explicit !== undefined,
              fromDefault: value.fromDefault,
              label,
            };
          });
      const label = [
        ...(this.#display.showStereotypes === false ? [] : ['«' + name + '»']),
        ...tags.map((t) => '{' + t.label + '}'),
      ].join('\n');
      if (!label) continue;
      if (label.length > 8000)
        throw new SemanticDataError([
          {
            severity: 'error',
            category: 'inconclusive',
            code: 'profile-caption-character-limit',
            path: '/options/profileDisplay',
            resourceUri: identity.resource,
            elementId: identity.ref,
            message: 'A profile caption exceeds the existing 8000-character presentation bound.',
            hint: 'Select fewer or shorter tag values; no native data was truncated.',
          },
        ]);
      this.bindings.push({
        presentationId,
        occurrenceId,
        ...(memberKey === undefined ? {} : { memberKey }),
        application: identity,
        profile: instance.profile,
        stereotype: instance.stereotype,
        base: instance.base,
        label,
        tags,
      });
      result.push({ name, label });
    }
    return result;
  }
}
