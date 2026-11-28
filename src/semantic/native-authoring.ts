import { getNativeUmlTextCapabilities } from './native-text-capabilities.js';
import { nativeExpandedProfileTargets } from './expanded-profile-library.js';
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

export function getNativeUmlAuthoringCapabilities() {
  return immutableData({
    nativeVersion: '2.5.1',
    input: 'passive declarative data through SDK,CLI and stdio MCP',
    passiveRequest: {
      format: 'inkstick.native-uml-authoring',
      version: 1,
      sdk: 'authorNativeUmlRequest',
      cli: 'semantic-author',
      mcp: 'inkstick_semantic_author',
      operations: ['build', 'reconcile', 'compile-text', 'reconcile-text'],
      maximumJsonCharacters: 4000000,
      sharedAdmissionAndAuthoringWork: true,
      installedArchiveProof: 'docs/native-js-authoring.txt',
    },
    builder: 'buildNativeUmlWorkspace',
    nativeText: getNativeUmlTextCapabilities(),
    canonicalFormat: 'inkstick.uml-workspace',
    declarationKinds: [
      'package',
      'profile',
      'profile-application',
      'activity',
      'interaction',
      'time-observation',
      'duration-observation',
      'time-expression',
      'duration-expression',
      'time-constraint',
      'duration-constraint',
      'state-machine',
      'any-receive-event',
      'class',
      'interface',
      'datatype',
      'primitive-type',
      'enumeration',
      'association',
      'association-class',
      'generalization',
      'interface-realization',
      'template-binding',
    ],
    associationAuthoring: {
      ordinaryArity: '2to256',
      associationClassArity: 2,
      classifierOwnedEnds: true,
      orderedQualifiers: true,
      propertyModifiers: true,
      operationRedefinition: true,
      explicitBinaryAndNarySelectors: true,
    },
    ownedMembers: ['Property', 'Operation', 'Parameter', 'EnumerationLiteral'],
    classifierTemplates: {
      signatures: 'RedefinableTemplateSignature',
      formalKind: 'ClassifierTemplateParameter',
      explicitParameteredElementAliases: true,
      referenceDefaults: true,
      signatureExtensionAndOrder: true,
      partialAndMultipleBindings: true,
      literalDefaultSourceDecision: 'typed-value-template-parameter',
      scalarValueFormals: 'Explicit typed LiteralSpecification parametered elements and owned defaults on TemplateParameter',
    },
    profileDefinitions: {
      carrierVersion: 2,
      rootProfilesOnly: false,
      nestedProfiles: true,
      declaredImports: ['package-import', 'element-import'],
      extensionTargets: nativeExpandedProfileTargets,
      stereotypeInheritance: true,
      multipleCandidateRoles: true,
      oneActiveRolePerInstance: true,
      libraries: ['UML::Target', 'ProfilePrimitiveTypes::Name(20131001)'],
      applications: true,
    },
    profileApplications: {
      typedValues: true,
      explicitBaseProperties: true,
      oneActiveRolePerInstance: true,
      scope: 'native nearest/ancestor Package with declared expanded Profile imports',
      completePublication: 'explicit completeProfileApplications request option',
      carrierAliasesAreNativeMetaclasses: false,
      modelAlias: 'optional alias for the existing fixed root Model identity',
    },
    enumerationDefaults: {
      kind: 'Enumeration',
      nativeMetaclass: 'InstanceValue',
      target: 'EnumerationLiteral',
    },
    activityAuthoring: {
      nodes: [
        'OpaqueAction',
        'InitialNode',
        'ActivityFinalNode',
        'FlowFinalNode',
        'DecisionNode',
        'MergeNode',
        'ForkNode',
        'JoinNode',
        'CentralBufferNode',
        'ActivityParameterNode',
        'InputPin',
        'OutputPin',
      ],
      flows: ['ControlFlow', 'ObjectFlow'],
      partitions: 'one-level native memberships;view parents select actual lane membership',
      guards: 'owned literal or passive OpaqueExpression',
      tokenExecution: false,
      completeActivityValidation: false,
    },
    stateAuthoring: {
      vertices: ['State', 'FinalState', 'Pseudostate'],
      pseudostates: [
        'initial',
        'choice',
        'junction',
        'fork',
        'join',
        'shallowHistory',
        'deepHistory',
      ],
      recursiveRegions: true,
      transitionKinds: ['external', 'internal', 'local'],
      events: ['AnyReceiveEvent'],
      passiveOpaqueBodies: true,
      guards: 'owned Constraint with literal or passive OpaqueExpression specification',
      deferredTriggers: 'inspectable records;no scheduling',
      pssmExecution: false,
      completeStateValidation: false,
    },
    interactionAuthoring: {
      directMessages: true,
      messageSorts: [
        'synchCall',
        'asynchCall',
        'asynchSignal',
        'reply',
        'createMessage',
        'deleteMessage',
      ],
      ends: ['complete', 'found', 'lost'],
      representedPropertiesAndSelectors: true,
      namedArgumentIdentities: true,
      nativeFragmentOrderAndGeneralOrdering: true,
      explicitViewLinearization: true,
      combinedFragments: true,
      operators: ['alt', 'opt', 'loop', 'par'],
      nestedOperands: true,
      executions: ['BehaviorExecutionSpecification', 'ActionExecutionSpecification'],
      interactionUse: true,
      traceExecution: false,
    },
    timingAuthoring: {
      stateInvariants: true,
      nativeTemporalMetaclasses: [
        'TimeObservation',
        'DurationObservation',
        'TimeExpression',
        'Duration',
        'TimeConstraint',
        'DurationConstraint',
        'TimeInterval',
        'DurationInterval',
      ],
      exactNativeValues: true,
      scalarAndUnorderedFirstEventFacts: true,
      aliasBasedTimingView: true,
      explicitSamplesAndSegments: true,
      inferredPersistentState: false,
      unitConversion: false,
      scheduler: false,
    },
    literalKinds: ['String', 'Boolean', 'Integer', 'Real', 'UnlimitedNatural', 'Null'],
    primitiveLibrary: 'explicit primitiveTypes:true;existing native251 dated library',
    authoredResources: {
      maximum: 64,
      resourceQualifiedAliases: true,
      collectBeforeLinking: true,
      sharedAuthoringWork: true,
      singleResourceOmissionCompatible: true,
    },
    qualifiedAliases: true,
    deterministicBackingIdentities: true,
    sourceOrigins: true,
    fullW1ThroughW5Authoring: true,
    reconciliation: true,
    reconciliationPolicy: {
      entryPoint: 'reconcileNativeUmlWorkspace',
      explicitAliasScopes: true,
      actualBackingOwnershipRoles: true,
      explicitCompositeDeletions: true,
      profileInstancesAndHashes: true,
      retainedOrExplicitViewEdits: true,
      allBehavioralFacetsValidated: false,
      uuidReconciliation: false,
    },
    remoteJavaScriptExecution: false,
    limits: {
      defaultMaxAuthoringSteps: 100000,
      maximumInputDepth: 32,
      maximumAliasCharacters: 256,
      maximumViews: 64,
    },
    fullModelValidation: false,
    fullUmlConformance: false,
    reference: 'docs/native-js-authoring.txt',
  } as const);
}
