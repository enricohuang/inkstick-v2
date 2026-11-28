import { z } from 'zod';
import { SemanticDataError, semanticAtomSchema, type UmlModelDocument, type UmlModelAtom } from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
import { NativeProfileIndex } from './profiles.js';
import {
  NativeAuthoringContext,
  authoringAliasSchema,
  authoringReferenceSchema,
  authoringSourceSchema,
  authoringId,
  type AuthoringNode,
} from './native-authoring-context.js';
import type { NativeAuthoringSource } from './native-authoring-types.js';

const identified = { alias: authoringAliasSchema, source: authoringSourceSchema.optional() };
const scalar = semanticAtomSchema.refine(
  (value) => !value || typeof value !== 'object' || !('ref' in value),
  'Use {element:ALIAS} for a semantic reference;raw native IDs are not authoring input.',
);
const value = z.union([scalar, z.strictObject({ element: authoringReferenceSchema })]);
const instanceSchema = z.strictObject({
  ...identified,
  stereotype: authoringReferenceSchema,
  base: authoringReferenceSchema,
  baseProperties: z.array(authoringReferenceSchema).min(1).max(256),
  values: z
    .array(
      z.strictObject({
        property: authoringReferenceSchema,
        values: z.array(value).max(10000),
      }),
    )
    .max(10000)
    .optional(),
});
const applicationSchema = z.strictObject({
  ...identified,
  kind: z.literal('profile-application'),
  package: authoringReferenceSchema,
  profile: authoringReferenceSchema,
  isStrict: z.boolean().optional(),
  instances: z.array(instanceSchema).max(10000).optional(),
});
interface PreparedInstance {
  readonly alias: string;
  readonly identity: UmlModelIdentity;
  readonly path: string;
  readonly source?: NativeAuthoringSource;
  stereotype?: UmlModelIdentity;
  base?: UmlModelIdentity;
  baseProperties?: UmlModelIdentity[];
  values?: { property: UmlModelIdentity; values: UmlModelAtom[] }[];
}
export interface AuthoringProfileApplicationDraft {
  readonly node: AuthoringNode;
  readonly identity: UmlModelIdentity;
  readonly path: string;
  profile?: UmlModelIdentity;
  readonly instances: PreparedInstance[];
}

/**
 * The expanded Profile carrier identifies each stereotype instance and its base
 * Property. UML 2.5.1 §§12.3.3.3 and 12.4.9.6 distinguish application scope
 * from the single active role checked during native workspace admission.
 */
export function authorNativeProfileApplication(
  c: NativeAuthoringContext,
  input: unknown,
  scope: readonly string[],
  path: string,
): void {
  const s = c.parse(applicationSchema, input, path);
  c.expandedProfiles = true;
  const node = c.declare(scope, s.alias, 'ProfileApplication', path, s.source);
  c.scalar(node, s, ['isStrict']);
  const frame: AuthoringProfileApplicationDraft = {
    node,
    identity: { resource: c.resource, ref: node.id },
    path,
    instances: [],
  };
  c.profileApplications.push(frame);
  c.pending.push(() => {
    const owner = c.resolve(s.package, scope, path + '/package', 'Package', s.source);
    const profile = c.resolve(s.profile, scope, path + '/profile', 'Profile', s.source);
    c.attach(c.authored(owner, path + '/package'), 'profileApplication', node);
    node.properties.applyingPackage = [c.ref(owner.element)];
    node.properties.appliedProfile = [c.ref(profile.element)];
    frame.profile = profile.element;
  });
  const names = new Set<string>();
  for (const [i, spec] of (s.instances ?? []).entries()) {
    const at = path + '/instances/' + i;
    if (names.has(spec.alias))
      c.fail(
        'invalid-model',
        'native-authoring-duplicate-alias',
        at + '/alias',
        'Stereotype instance aliases must be unique in their application declaration.',
        spec.source,
      );
    names.add(spec.alias);
    const full = [...scope, s.alias, spec.alias];
    const identity = { resource: c.resource, ref: authoringId(full, 's') };
    c.spend(identity.ref.length + 1);
    const prepared: PreparedInstance = {
      alias: full.join('::'),
      identity,
      path: at,
      source: spec.source,
    };
    frame.instances.push(prepared);
    c.origins.push({
      element: identity,
      path: at,
      role: 'stereotype-instance',
      ...(spec.source ? { source: spec.source } : {}),
    });
    c.pending.push(() => {
      prepared.stereotype = c.resolve(
        spec.stereotype,
        scope,
        at + '/stereotype',
        'Stereotype',
        spec.source,
      ).element;
      prepared.base = c.resolve(spec.base, scope, at + '/base', undefined, spec.source).element;
      prepared.baseProperties = spec.baseProperties.map(
        (property, j) =>
          c.resolve(property, scope, at + '/baseProperties/' + j, 'Property', spec.source)
            .element,
      );
      prepared.values = (spec.values ?? []).map((tag, j) => ({
        property: c.resolve(
          tag.property,
          scope,
          at + '/values/' + j + '/property',
          'Property',
          spec.source,
        ).element,
        values: tag.values.map((value, k) => {
          c.spend();
          return value && typeof value === 'object' && 'element' in value
            ? c.resolve(
                value.element,
                scope,
                at + '/values/' + j + '/values/' + k,
                undefined,
                spec.source,
              ).element
            : value;
        }),
      }));
    });
  }
}

/** Finish hashes and carrier data jointly before native workspace admission. */
export function finishNativeAuthoringProfiles(
  c: NativeAuthoringContext,
  model: UmlModelDocument,
): UmlModelDocument {
  if (!c.profileApplications.length) return model;
  const definitions = new NativeProfileIndex(model, {
    expandedProfiles: true,
    maxSteps: c.options.maxClassifierSteps,
    maxReferenceFacts: c.options.maxReferenceFacts,
    consumeWork: () => c.spend(),
  });
  const bindings = c.profileApplications.map((frame) => {
    const profile = definitions.profile(frame.profile!);
    c.spend(profile.definitionHash.length);
    return {
      application: frame.identity,
      profile: profile.identity,
      definitionHash: profile.definitionHash,
    };
  });
  const instances = c.profileApplications.flatMap((frame, index) =>
    frame.instances.map((instance) => {
      let stereotype;
      try {
        stereotype = definitions.stereotypeInScope(frame.profile!, instance.stereotype!);
      } catch (error) {
        if (!(error instanceof SemanticDataError) ||
          !error.diagnostics.some(d => d.code === 'profile-stereotype-not-visible')) throw error;
        c.fail('invalid-model', 'stereotype-definition-required', instance.path + '/stereotype',
          'The declared Profile scope must make this exact Stereotype available.', instance.source);
      }
      const binding = bindings[index]!;
      const local = stereotype.profile.resource === binding.profile.resource &&
        stereotype.profile.ref === binding.profile.ref;
      const profile = local ? binding.profile : stereotype.profile;
      const definitionHash = local ? binding.definitionHash : definitions.profile(profile).definitionHash;
      if (!local) c.spend(definitionHash.length);
      c.stereotypeApplications.push({
        alias: instance.alias,
        instance: instance.identity,
        stereotype: instance.stereotype!,
        path: instance.path,
        ...(instance.source ? { source: instance.source } : {}),
      });
      return {
        id: instance.identity.ref,
        resource: instance.identity.resource,
        profile,
        definitionHash,
        stereotype: instance.stereotype!,
        base: instance.base!,
        baseProperties: instance.baseProperties!,
        values: instance.values!,
      };
    }),
  );
  return { ...model, profileData: { version: 2, bindings, instances } };
}
