import { z } from 'zod';
import { NativeAuthoringContext, authoringSourceSchema } from './native-authoring-context.js';
import { buildNativeUmlWorkspace } from './native-authoring.js';
import {
  parseUmlWorkspaceJson,
  SemanticWorkspaceBindings,
  type UmlModelWorkspace,
} from './workspace.js';
import {
  semanticResourceUriSchema,
  type UmlModelAtom,
  type UmlModelDocument,
  type UmlModelResource,
} from './resources.js';
import { NativeProfileIndex } from './profiles.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { nativePrimitiveTypesLibrary } from './primitive-types.js';
import { nativeExpandedProfileLibraries } from './expanded-profile-library.js';
import { immutableData } from './immutable.js';
import type {
  NativeAuthoringReconciliationBase,
  NativeUmlWorkspaceDeclaration,
  NativeUmlResourcesDeclaration,
  NativeUmlReconciliationOptions,
  NativeUmlReconciliationResult,
  NativeAuthoringBinding,
} from './native-authoring-types.js';
import {
  NativeAuthoringIdentityReconciliation,
  reconciliationAlias,
  reconciliationConflict as conflict,
  reconciliationKey as key,
  reconciliationRules,
  previousReconciliationAlias,
} from './native-authoring-reconcile-identities.js';
const identity = z.strictObject({
  resource: semanticResourceUriSchema,
  ref: z.string().min(1),
});
const reference = z.union([
  z.string().min(1),
  z.strictObject({ alias: z.string().min(1), resource: semanticResourceUriSchema.optional() }),
]);
const source = authoringSourceSchema.optional();
const binding = z.strictObject({
  alias: z.string().min(1),
  element: identity,
  metaclass: z.string().min(1),
  path: z.string(),
  source,
});
const origin = z.strictObject({
  element: identity,
  path: z.string(),
  role: z.string().optional(),
  source,
});
const instanceBinding = z.strictObject({
  alias: z.string().min(1),
  instance: identity,
  stereotype: identity,
  path: z.string(),
  source,
});
const baseSchema = z.object({
  workspace: z.unknown(),
  aliases: z.array(binding),
  origins: z.array(origin).optional(),
  stereotypeApplications: z.array(instanceBinding).optional(),
});
const decision = z.strictObject({ alias: reference, previous: reference });
const count = z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional();
const optionsSchema = z.strictObject({
  bindings: z.array(decision).optional(),
  instanceBindings: z.array(decision).optional(),
  remove: z.array(reference).optional(),
  removeInstances: z.array(reference).optional(),
  removeViews: z.array(z.string().min(1)).optional(),
  maxAuthoringSteps: count,
  maxReferenceFacts: count,
  maxClassifierSteps: count,
  maxTemplateBindings: count,
  completeProfileApplications: z.boolean().optional(),
  sourceName: z.string().optional(),
});
function guardOptions(options: NativeUmlReconciliationOptions) {
  if (
    !options ||
    typeof options !== 'object' ||
    Array.isArray(options) ||
    ![Object.prototype, null].includes(Object.getPrototypeOf(options))
  )
    new NativeAuthoringContext({}).fail(
      'malformed-transport',
      'native-authoring-reconciliation-options',
      '/options',
      'Use passive reconciliation option data.',
    );
  const descriptors: Record<string, PropertyDescriptor> =
    Object.getOwnPropertyDescriptors(options);
  const limit = descriptors.maxAuthoringSteps,
    name = descriptors.sourceName;
  if (limit && !('value' in limit))
    new NativeAuthoringContext({}).fail(
      'malformed-transport',
      'native-authoring-reconciliation-options',
      '/options/maxAuthoringSteps',
      'An authoring limit cannot be an executable accessor.',
    );
  const c = new NativeAuthoringContext({
    maxAuthoringSteps: limit?.value,
    sourceName:
      name && 'value' in name && typeof name.value === 'string' ? name.value : undefined,
  });
  delete descriptors.maxAuthoringSteps;
  c.passive(Object.defineProperties({}, descriptors), '/options');
  return { c, options: c.parse(optionsSchema, options, '/options') };
}
function librarySignature(c: NativeAuthoringContext, resource: UmlModelResource) {
  return JSON.stringify(
    [...resource.elements]
      .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
      .map((n) => {
        c.spend();
        return {
          id: n.id,
          metaclass: n.metaclass,
          properties: Object.fromEntries(
            Object.keys(n.properties)
              .sort()
              .map((field) => {
                c.spend(n.properties[field]!.length + 1);
                const values = n.properties[field]!.map((atom) =>
                  atom && typeof atom === 'object'
                    ? Object.fromEntries(
                        Object.entries(atom).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
                      )
                    : atom,
                );
                if (!c.catalog.property(n.metaclass, field).ordered)
                  values.sort((a, b) =>
                    JSON.stringify(a) < JSON.stringify(b)
                      ? -1
                      : JSON.stringify(a) > JSON.stringify(b)
                        ? 1
                        : 0,
                  );
                return [field, values];
              }),
          ),
        };
      }),
  );
}
/**
 * Build the candidate graph first, then rewrite every model and view
 * carrier with a single identity map. Admit the whole candidate before
 * returning an immutable snapshot, so a failed edit leaves the base intact.
 */
export function reconcileNativeUmlWorkspace(
  input: NativeUmlWorkspaceDeclaration | NativeUmlResourcesDeclaration,
  existing: NativeAuthoringReconciliationBase,
  request: NativeUmlReconciliationOptions = {},
): NativeUmlReconciliationResult {
  const guarded = guardOptions(request),
    c = guarded.c,
    o = guarded.options;
  c.passive(existing, '/existing');
  const base = c.parse(baseSchema, existing, '/existing'),
    limits = {
      maxReferenceFacts: o.maxReferenceFacts,
      maxClassifierSteps: o.maxClassifierSteps,
      maxTemplateBindings: o.maxTemplateBindings,
    },
    oldWorkspace = new SemanticWorkspaceBindings(parseUmlWorkspaceJson(base.workspace), limits)
      .document;
  if (oldWorkspace.model.umlVersion !== '2.5.1')
    c.fail(
      'unsupported-capability',
      'native-authoring-reconciliation-version',
      '/existing/workspace/model/umlVersion',
      'Alias reconciliation requires native UML2.5.1;no model-version migration is inferred.',
    );
  if (oldWorkspace.model.profileData?.version === 1)
    c.fail(
      'unsupported-capability',
      'native-authoring-reconciliation-carrier',
      '/existing/workspace/model/profileData/version',
      'Flat carrier1migration is outside expanded native authoring reconciliation.',
    );
  const remaining = c.max - c.used;
  if (remaining < 1) c.spend();
  const fresh = buildNativeUmlWorkspace(input, {
    ...limits,
    maxAuthoringSteps: remaining,
    sourceName: o.sourceName,
    completeProfileApplications: o.completeProfileApplications,
  });
  c.spend(fresh.work.usedAuthoringSteps);
  const pinned = [
      nativePrimitiveTypesLibrary('2.5.1').resource,
      ...nativeExpandedProfileLibraries().resources,
    ],
    readonlyResources = new Set(pinned.map((r) => r.uri));
  for (const library of pinned) {
    const expected = librarySignature(c, library);
    for (const model of [oldWorkspace.model, fresh.workspace.model]) {
      const actual = model.resources.find((r) => r.uri === library.uri);
      if (actual && librarySignature(c, actual) !== expected)
        conflict(
          c,
          '/existing/workspace/model/resources',
          'Pinned library resource facts must retain their exact native projection.',
        );
    }
  }
  const rules = reconciliationRules(
      c,
      fresh.aliases,
      base.aliases,
      o.bindings ?? [],
      readonlyResources,
      '/options/bindings',
    ),
    map = new NativeAuthoringIdentityReconciliation(
      c,
      oldWorkspace.model,
      fresh.workspace.model,
      readonlyResources,
      base.aliases,
      fresh.aliases,
      base.origins ?? [],
      fresh.origins,
      rules,
    );
  const removed = new Map<string, { resource: string; ref: string }>();
  for (const [i, ref] of (o.remove ?? []).entries()) {
    const b = reconciliationAlias(c, base.aliases, ref, '/options/remove/' + i)!;
    if (readonlyResources.has(b.element.resource))
      conflict(c, '/options/remove/' + i, 'Pinned library records cannot be deleted.');
    for (const id of [b.element, ...map.oldOwners.allOwnedElements(b.element)]) {
      c.spend();
      removed.set(key(id), id);
    }
  }
  for (const id of removed.values())
    if (map.used.has(key(id)))
      conflict(c, '/options/remove', 'A retained identity cannot also be deleted.');
  for (const entry of map.oldEntries.values()) {
    c.spend();
    if (
      !readonlyResources.has(entry.identity.resource) &&
      !map.used.has(key(entry.identity)) &&
      !removed.has(key(entry.identity))
    )
      conflict(
        c,
        '/options/remove',
        'An existing native element would disappear;approve its owning alias deletion explicitly.',
      );
  }
  const oldInstances = oldWorkspace.model.profileData?.instances ?? [],
    newInstances = fresh.workspace.model.profileData?.instances ?? [],
    oldMeta = (base.stereotypeApplications ?? []).map((b) => ({
      alias: b.alias,
      element: b.instance,
      path: b.path,
    })),
    newMeta = (fresh.stereotypeApplications ?? []).map((b) => ({
      alias: b.alias,
      element: b.instance,
      path: b.path,
    })),
    instanceRules = [
      ...reconciliationRules(
        c,
        newMeta,
        oldMeta,
        o.instanceBindings ?? [],
        readonlyResources,
        '/options/instanceBindings',
      ),
      ...rules,
    ].sort((a, b) => b.alias.length - a.alias.length),
    instances = new Map<string, { resource: string; ref: string }>(),
    usedInstances = new Set<string>();
  for (const b of oldMeta)
    if (!oldInstances.some((i) => i.resource === b.element.resource && i.id === b.element.ref))
      conflict(
        c,
        '/existing/stereotypeApplications',
        'Existing classifier-instance alias metadata points to a missing instance.',
      );
  for (const b of newMeta) {
    const previous = previousReconciliationAlias(c, b, oldMeta, instanceRules);
    if (!previous) continue;
    if (
      previous.element.resource !== b.element.resource ||
      usedInstances.has(key(previous.element))
    )
      conflict(
        c,
        b.path,
        'Classifier-instance decisions must preserve one distinct identity in the same resource.',
      );
    instances.set(key(b.element), previous.element);
    usedInstances.add(key(previous.element));
  }
  const removedInstances = new Map<string, { resource: string; ref: string }>();
  for (const [i, ref] of (o.removeInstances ?? []).entries()) {
    const b = reconciliationAlias(c, oldMeta, ref, '/options/removeInstances/' + i)!;
    if (usedInstances.has(key(b.element)))
      conflict(
        c,
        '/options/removeInstances/' + i,
        'A retained classifier instance cannot also be deleted.',
      );
    removedInstances.set(key(b.element), b.element);
  }
  for (const i of oldInstances)
    if (
      !usedInstances.has(key({ resource: i.resource, ref: i.id })) &&
      !removedInstances.has(key({ resource: i.resource, ref: i.id }))
    )
      conflict(
        c,
        '/options/removeInstances',
        'An existing classifier instance would disappear;approve its deletion explicitly.',
      );
  const target = (id: { resource: string; ref: string }) => map.target(id),
    instanceTarget = (id: { resource: string; ref: string }) => instances.get(key(id)) ?? id;
  const atom = (a: UmlModelAtom, resource: string): UmlModelAtom => {
    c.spend();
    if (a && typeof a === 'object' && 'ref' in a) {
      const to = target({ resource: a.resource ?? resource, ref: a.ref });
      return {
        ...a,
        ref: to.ref,
        ...(a.resource === undefined ? {} : { resource: to.resource }),
      };
    }
    return a;
  };
  let model: UmlModelDocument = {
    ...fresh.workspace.model,
    resources: fresh.workspace.model.resources.map((r) =>
      readonlyResources.has(r.uri)
        ? (oldWorkspace.model.resources.find((old) => old.uri === r.uri) ?? r)
        : {
            ...r,
            elements: r.elements.map((n) => {
              const id = target({ resource: r.uri, ref: n.id });
              return {
                ...n,
                id: id.ref,
                properties: Object.fromEntries(
                  Object.entries(n.properties).map(([field, values]) => [
                    field,
                    values.map((a) => atom(a, r.uri)),
                  ]),
                ),
              };
            }),
          },
    ),
  };
  const present = new Set(model.resources.map((r) => r.uri));
  model = {
    ...model,
    resources: [
      ...model.resources,
      ...oldWorkspace.model.resources.filter(
        (r) => readonlyResources.has(r.uri) && !present.has(r.uri),
      ),
    ],
  };
  if (model.profileData) {
    const data = model.profileData;
    model = {
      ...model,
      profileData: {
        ...data,
        bindings: data.bindings.map((b) => ({
          ...b,
          application: target(b.application),
          profile: target(b.profile),
        })),
        instances: data.instances.map((i) => {
          const id = instanceTarget({ resource: i.resource, ref: i.id });
          return {
            ...i,
            resource: id.resource,
            id: id.ref,
            profile: target(i.profile),
            stereotype: target(i.stereotype),
            base: target(i.base),
            ...(i.baseProperties ? { baseProperties: i.baseProperties.map(target) } : {}),
            values: i.values.map((v) => ({
              ...v,
              property: target(v.property),
              values: v.values.map((a) => atom(a, i.resource)),
            })),
          };
        }),
      },
    };
    const definitions = new NativeProfileIndex(
        { ...model, profileData: { version: 2, bindings: [], instances: [] } },
        {
          expandedProfiles: true,
          maxSteps: o.maxClassifierSteps,
          maxReferenceFacts: o.maxReferenceFacts,
          consumeWork: () => c.spend(),
        },
      ),
      hash = (id: { resource: string; ref: string }) => {
        c.spend(64);
        return definitions.profile(id).definitionHash;
      };
    model = {
      ...model,
      profileData: {
        ...model.profileData!,
        bindings: model.profileData!.bindings.map((b) => ({
          ...b,
          definitionHash: hash(b.profile),
        })),
        instances: model.profileData!.instances.map((i) => ({
          ...i,
          definitionHash: hash(i.profile),
        })),
      },
    };
  }
  const mapView = (view: UmlModelWorkspace['views'][number]) => {
    c.spend();
    const v = view;
    return {
      ...v,
      occurrences: v.occurrences.map((occ) => ({
        ...occ,
        element: target(occ.element),
        ...(occ.associationEnds
          ? {
              associationEnds: [
                { ...occ.associationEnds[0], end: target(occ.associationEnds[0].end) },
                { ...occ.associationEnds[1], end: target(occ.associationEnds[1].end) },
              ] as const,
            }
          : {}),
        ...(occ.associationEndBindings
          ? {
              associationEndBindings: occ.associationEndBindings.map((e) => ({
                ...e,
                end: target(e.end),
              })),
            }
          : {}),
      })),
      ...(v.interactionView
        ? {
            interactionView: {
              ...v.interactionView,
              ...(v.interactionView.lifelineOrder
                ? { lifelineOrder: v.interactionView.lifelineOrder.map(target) }
                : {}),
              ...(v.interactionView.linearizations
                ? {
                    linearizations: v.interactionView.linearizations.map((l) => ({
                      scope: target(l.scope),
                      fragments: l.fragments.map(target),
                    })),
                  }
                : {}),
            },
          }
        : {}),
      ...(v.timingView
        ? {
            timingView: {
              ...v.timingView,
              ...(v.timingView.lifelineOrder
                ? { lifelineOrder: v.timingView.lifelineOrder.map(target) }
                : {}),
              samples: v.timingView.samples.map((s) => ({ ...s, element: target(s.element) })),
              ...(v.timingView.segments
                ? {
                    segments: v.timingView.segments.map((s) => ({
                      ...s,
                      lifeline: target(s.lifeline),
                      invariant: target(s.invariant),
                    })),
                  }
                : {}),
              ...(v.timingView.constraints
                ? {
                    constraints: v.timingView.constraints.map((a) => ({
                      ...a,
                      element: target(a.element),
                    })),
                  }
                : {}),
              ...(v.timingView.observations
                ? {
                    observations: v.timingView.observations.map((a) => ({
                      ...a,
                      element: target(a.element),
                    })),
                  }
                : {}),
              ...(v.timingView.messages
                ? {
                    messages: v.timingView.messages.map((m) => ({
                      ...m,
                      element: target(m.element),
                    })),
                  }
                : {}),
            },
          }
        : {}),
    };
  };
  const newViews = new Map(fresh.workspace.views.map((v) => [v.id, mapView(v)])),
    removeViews = new Set(o.removeViews ?? []),
    oldViews = new Map(oldWorkspace.views.map((v) => [v.id, v]));
  for (const id of removeViews)
    if (!oldViews.has(id) || newViews.has(id))
      conflict(
        c,
        '/options/removeViews',
        'A view deletion must select an existing view absent from the replacement declaration set.',
      );
  const retainedViews = oldWorkspace.views.filter(
      (v) => !removeViews.has(v.id) && !newViews.has(v.id),
    ),
    views = [
      ...oldWorkspace.views
        .filter((v) => !removeViews.has(v.id))
        .map((v) => newViews.get(v.id) ?? v),
      ...fresh.workspace.views
        .filter((v) => !oldViews.has(v.id))
        .map((v) => newViews.get(v.id)!),
    ];
  const workspace = new SemanticWorkspaceBindings({ ...fresh.workspace, model, views }, limits)
    .document;
  if (o.completeProfileApplications === true)
    new NativeProfileApplicationIndex(workspace.model, {
      maxSteps: o.maxClassifierSteps,
      maxReferenceFacts: o.maxReferenceFacts,
      completeApplications: true,
      consumeWork: () => c.spend(),
    }).assertApplications();
  return immutableData({
    ...fresh,
    workspace,
    aliases: fresh.aliases.map((b) => ({ ...b, element: target(b.element) })),
    origins: fresh.origins.map((o) => ({
      ...o,
      element: o.role === 'stereotype-instance' ? instanceTarget(o.element) : target(o.element),
    })),
    ...(fresh.stereotypeApplications?.length
      ? {
          stereotypeApplications: fresh.stereotypeApplications.map((b) => ({
            ...b,
            instance: instanceTarget(b.instance),
            stereotype: target(b.stereotype),
          })),
        }
      : {}),
    work: { maxAuthoringSteps: c.max, usedAuthoringSteps: c.used },
    reconciliation: {
      reused: [...map.mapped.values()],
      created: [...map.newEntries.values()]
        .filter(
          (e) =>
            !readonlyResources.has(e.identity.resource) && !map.mapped.has(key(e.identity)),
        )
        .map((e) => e.identity),
      removed: [...removed.values()],
      reusedInstances: [...instances.values()],
      removedInstances: [...removedInstances.values()],
      retainedViews: retainedViews.map((v) => v.id),
      genericWorkspaceAdmission: true,
      allBehavioralFacetsValidated: false,
      uuidReconciliation: false,
    },
  });
}
