import { z } from 'zod';
import { semanticResourceUriSchema, SemanticDataError } from './resources.js';
import { SemanticWorkspaceBindings, type UmlAssociationEndSelector, type UmlModelWorkspace } from './workspace.js';
import { immutableData } from './immutable.js';
import { NativeAuthoringContext, authoringAliasSchema, authoringId, authoringReferenceSchema } from './native-authoring-context.js';
import { authorNativeTimingView, authoringTimingViewSchema } from './native-authoring-timing.js';
import { finishNativeAuthoringProfiles } from './native-authoring-profile-applications.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { authorNativeResources } from './native-authoring-resources.js';
import type {
  NativeUmlResourcesDeclaration, NativeUmlWorkspaceDeclaration, NativeUmlAuthoringOptions, NativeUmlAuthoringResult,
} from './native-authoring-types.js';

export type * from './native-authoring-types.js';

const selectorSchema = z.strictObject({
  end: authoringReferenceSchema, occurrence: authoringAliasSchema,
});
const sequenceIntentSchema = z.strictObject({
  version: z.literal(1),
  lifelineOrder: z.array(authoringReferenceSchema).max(10000).optional(),
  linearizations: z.array(z.strictObject({
    scope: authoringReferenceSchema,
    fragments: z.array(authoringReferenceSchema).max(10000),
  })).max(10000).optional(),
});
const viewSchema = z.strictObject({
  id: authoringAliasSchema,
  kind: z.enum(['class', 'activity', 'state', 'sequence', 'timing']),
  timingView: authoringTimingViewSchema.optional(),
  interactionView: sequenceIntentSchema.optional(),
  title: z.string().max(8000).optional(),
  occurrences: z.array(z.strictObject({
    alias: authoringAliasSchema,
    element: authoringReferenceSchema,
    parent: authoringAliasSchema.optional(),
    hidden: z.boolean().optional(),
    associationEnds: z.tuple([selectorSchema, selectorSchema]).optional(),
    associationEndBindings: z.array(selectorSchema).min(3).max(256).optional(),
  })).max(10000),
});
const resourceSchema = z.strictObject({
  resource: semanticResourceUriSchema,
  name: z.string().max(8000).optional(),
  modelAlias: authoringAliasSchema.optional(),
  declarations: z.array(z.unknown()).max(10000),
});
const sharedOptions = {
  umlVersion: z.literal('2.5.1'),
  primitiveTypes: z.boolean().optional(),
  views: z.array(viewSchema).max(64).optional(),
};
const specification = resourceSchema.extend(sharedOptions);
const resourcesSpecification = z.strictObject({
  ...sharedOptions, resources: z.array(resourceSchema).min(1).max(64),
});

/**
 * Resolve explicit view order to native role identities after collecting all
 * resources. Fragment ownership and order in the native Interaction are intact.
 */
function qualifySequenceIntent(
  c: NativeAuthoringContext, intent: z.infer<typeof sequenceIntentSchema>, path: string,
) {
  return {
    version: 1 as const,
    ...(intent.lifelineOrder ? {
      lifelineOrder: intent.lifelineOrder.map((ref, i) =>
        c.resolve(ref, [], path + '/lifelineOrder/' + i, 'Lifeline').element),
    } : {}),
    ...(intent.linearizations ? {
      linearizations: intent.linearizations.map((row, i) => {
        const location = path + '/linearizations/' + i;
        return {
          scope: c.resolve(row.scope, [], location + '/scope', 'InteractionFragment').element,
          fragments: row.fragments.map((ref, j) =>
            c.resolve(ref, [], location + '/fragments/' + j, 'InteractionFragment').element),
        };
      }),
    } : {}),
  };
}

/** Lower typed authoring declarations into the canonical native workspace. */
export function buildNativeUmlWorkspace(
  input: NativeUmlWorkspaceDeclaration | NativeUmlResourcesDeclaration,
  options: NativeUmlAuthoringOptions = {},
): NativeUmlAuthoringResult {
  const c = new NativeAuthoringContext(options);
  if (options.completeProfileApplications !== undefined && typeof options.completeProfileApplications !== 'boolean')
    c.fail('malformed-transport', 'native-authoring-options', '/options/completeProfileApplications',
      'Use an explicit Boolean complete-profile publication policy.');
  c.passive(input);
  const spec = c.parse(z.union([specification, resourcesSpecification]), input, '');
  const resources = authorNativeResources(
    c, 'resources' in spec ? spec.resources : [spec], 'resources' in spec, spec.primitiveTypes,
  );
  const views: UmlModelWorkspace['views'][number][] = [];
  const seen = new Set<string>();
  for (const [index, view] of (spec.views ?? []).entries()) {
    const path = '/views/' + index;
    if (seen.has(view.id)) c.fail('invalid-model', 'native-authoring-view-duplicate', path + '/id', 'View IDs must be unique.');
    seen.add(view.id);
    const aliases = new Set<string>();
    for (const occurrence of view.occurrences) {
      if (aliases.has(occurrence.alias))
        c.fail('invalid-model', 'native-authoring-occurrence-duplicate', path + '/occurrences',
          'Occurrence aliases must be unique in each view.');
      aliases.add(occurrence.alias);
    }
    if (view.interactionView && view.kind !== 'sequence')
      c.fail('malformed-transport', 'native-authoring-interaction-view-family', path + '/interactionView',
        'Explicit interactionView intent needs a Sequence view.');
    if (view.timingView && view.kind !== 'timing')
      c.fail('malformed-transport', 'native-authoring-timing-view-family', path + '/timingView',
        'Explicit timingView intent needs a Timing view.');
    views.push({
      id: view.id, kind: view.kind, ...(view.title === undefined ? {} : { title: view.title }),
      ...(view.interactionView ? {
        interactionView: qualifySequenceIntent(c, view.interactionView, path + '/interactionView'),
      } : {}),
      ...(view.timingView ? {
        timingView: authorNativeTimingView(c, view.timingView, path + '/timingView'),
      } : {}),
      occurrences: view.occurrences.map((occurrence, index) => {
        c.spend();
        const location = path + '/occurrences/' + index;
        if (occurrence.parent !== undefined && !aliases.has(occurrence.parent))
          c.fail('invalid-model', 'native-authoring-occurrence-parent', location + '/parent',
            'The parent needs an actual occurrence alias in this view.');
        if (occurrence.associationEnds && occurrence.associationEndBindings)
          c.fail('malformed-transport', 'native-authoring-selector-conflict', location,
            'Choose exactly one binary or nary end-selector field.');
        // A native end has an element identity. The selected glyph has
        // its own view occurrence ID and can be duplicated in another view.
        const selectors = (rows: readonly z.infer<typeof selectorSchema>[], field: string) =>
          rows.map((row, index) => {
            c.spend();
            const path = location + '/' + field + '/' + index;
            if (!aliases.has(row.occurrence))
              c.fail('invalid-model', 'native-authoring-selector-occurrence', path + '/occurrence',
                'Select an actual occurrence alias in this view.');
            return {
              end: c.resolve(row.end, [], path + '/end', 'Property').element,
              occurrence: authoringId([view.id, row.occurrence], 'v'),
            };
          });
        return {
          id: authoringId([view.id, occurrence.alias], 'v'),
          element: c.resolve(occurrence.element, [], location + '/element').element,
          ...(occurrence.hidden === undefined ? {} : { hidden: occurrence.hidden }),
          ...(occurrence.associationEnds ? {
            associationEnds: selectors(occurrence.associationEnds, 'associationEnds') as [UmlAssociationEndSelector, UmlAssociationEndSelector],
          } : {}),
          ...(occurrence.associationEndBindings ? {
            associationEndBindings: selectors(occurrence.associationEndBindings, 'associationEndBindings'),
          } : {}),
          ...(occurrence.parent === undefined ? {} : { parent: authoringId([view.id, occurrence.parent], 'v') }),
        };
      }),
    });
  }
  let workspace: UmlModelWorkspace = {
    format: 'inkstick.uml-workspace', version: 1,
    model: {
      format: 'inkstick.uml-model', version: 1, umlVersion: spec.umlVersion, resources,
      ...(c.expandedProfiles ? { profileData: { version: 2, bindings: [], instances: [] } } : {}),
    },
    views,
  };
  try {
    workspace = { ...workspace, model: finishNativeAuthoringProfiles(c, workspace.model) };
    workspace = new SemanticWorkspaceBindings(workspace, {
      maxReferenceFacts: options.maxReferenceFacts,
      maxClassifierSteps: options.maxClassifierSteps,
      maxTemplateBindings: options.maxTemplateBindings,
    }).document;
    if (options.completeProfileApplications === true)
      new NativeProfileApplicationIndex(workspace.model, {
        maxSteps: options.maxClassifierSteps,
        maxReferenceFacts: options.maxReferenceFacts,
        completeApplications: true,
        consumeWork: () => c.spend(),
      }).assertApplications();
  } catch (error) {
    if (!(error instanceof SemanticDataError)) throw error;
    throw new SemanticDataError(error.diagnostics.map(diagnostic => {
      const origin = c.origins.find(row =>
        row.element.resource === diagnostic.resourceUri && row.element.ref === diagnostic.elementId);
      return origin ? {
        ...diagnostic,
        hint: diagnostic.hint + ' Authoring declaration:' + origin.path,
        ...(origin.source ? { source: origin.source } : {}),
      } : diagnostic;
    }));
  }
  return immutableData({
    format: 'inkstick.native-authoring-result', version: 1, workspace,
    aliases: c.aliases, origins: c.origins,
    ...(c.stereotypeApplications.length ? { stereotypeApplications: c.stereotypeApplications } : {}),
    work: { maxAuthoringSteps: c.max, usedAuthoringSteps: c.used }, fullModelValidation: false,
  });
}
