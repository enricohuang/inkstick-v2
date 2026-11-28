import { NativeFumlActivityExecutor, type FumlBehaviorExecution } from '../execution/fuml-activities.js';
import { parseFumlExecutionRequest, type FumlExecutionRequest } from '../execution/fuml-execution-request.js';
import { parseFumlLiteralRequest, type FumlLiteralRequest } from '../execution/fuml-literals.js';
import { NativeFumlLocusEvaluator, type FumlLocusSnapshot } from '../execution/fuml-locus.js';
import { NativeFumlValueEvaluator, type FumlValueEvaluation } from '../execution/fuml-values.js';
import { NativeActivityIndex, type NativeActivityReport } from './activities.js';
import { NativeAssociationIndex } from './associations.js';
import { NativeCallActionIndex } from './calls.js';
import { getUmlMetamodelCatalog, type SemanticUmlRelease } from './catalog.js';
import { NativeClassifierIndex } from './classifiers.js';
import { NativeConditionalIndex, type NativeConditionalReport } from './conditionals.js';
import { diagramInspectionFailure, inspectUmlDiagramDocument, type UmlDiagramInspection } from './diagram-index.js';
import { immutableData } from './immutable.js';
import { NativeInstanceIndex } from './instances.js';
import { NativeLoopIndex, type NativeLoopReport } from './loops.js';
import { NativeMultiplicityIndex, type NativeMultiplicityResult } from './multiplicity.js';
import { parseNativeNodeQueryRequests, type NativeNodeQueryRequest, type NativeNodeQueryResult } from './node-query-requests.js';
import { NativeOperationIndex } from './operations.js';
import type { NativePackageMergeResult } from './package-merge-expansion.js';
import {
  parseNativePackageMergeExpansionQueries, parseNativePackageMergeTraitRequests,
  type NativePackageMergeExpansionQuery, type NativePackageMergeTraitRequest,
} from './package-merge-traits.js';
import { NativePackageMergeIndex, type NativePackageMergeTraitProjection } from './package-merges.js';
import { assertNativePackageMergeTopology } from './package-merge-native-graph.js';
import { NativeOwnershipIndex, type UmlModelIdentity } from './ownership.js';
import { NativePinIndex, type NativePinReport } from './pins.js';
import { NativePortIndex } from './ports.js';
import type { NativePrimitiveSlotReport } from './primitive-slots.js';
import { NativeProfileApplicationIndex, type NativeProfileApplicationReport } from './profile-applications.js';
import type { NativeProfileTagReport } from './profile-tags.js';
import { NativeStoredPropertyIndex } from './properties.js';
import { NativePropertyIndex } from './property-rules.js';
import type { NativePropertySubsettingReport } from './property-subsetting.js';
import { NativeRedefinitionIndex, type NativeRedefinitionReport } from './redefinitions.js';
import { NativeReferenceRelations } from './relations.js';
import { SemanticResourceRepository } from './repository.js';
import {
  parseUmlModelJson, readSemanticJson, SemanticDataError,
  type SemanticDiagnostic, type UmlModelDocument, type UmlModelReference,
} from './resources.js';
import { inspectUmlMetamodelSource, type UmlMetamodelSourceInspection } from './source-inspect.js';
import { hasNativeStructuralPolicy } from './structural-policy.js';
import type { NativeClassifierComposition } from './template-composition.js';
import {
  parseNativeClassifierCompositionRequests, parseNativeTemplateTransferRequests, type NativeTemplateTransfer,
} from './template-transfer.js';
import { NativeTemplateIndex } from './templates.js';
import {
  NativeValueSpecificationIndex, parseNativeValueQueryRequests, type NativeValueQueryRequest, type NativeValueQueryResult,
} from './value-specifications.js';
import { parseUmlWorkspaceJson, SemanticWorkspaceBindings, type UmlModelWorkspace } from './workspace.js';

export interface NativeInspectionOptions {
  readonly sourceName?: string;
  readonly maxReferenceFacts?: number;
  readonly maxClassifierSteps?: number;
  readonly templateTransfers?: readonly UmlModelReference[] | string;
  readonly classifierCompositions?: readonly UmlModelReference[] | string;
  readonly maxTemplateTransferSteps?: number;
  readonly maxTemplateBindings?: number;
  readonly packageMergeTraits?: readonly NativePackageMergeTraitRequest[] | string;
  readonly packageMergeExpansions?: readonly NativePackageMergeExpansionQuery[] | string;
  readonly valueQueries?: readonly NativeValueQueryRequest[] | string;
  readonly redefinitionChecks?: boolean;
  readonly activityChecks?: boolean;
  readonly controlNodeChecks?: boolean;
  readonly pinChecks?: boolean;
  readonly loopChecks?: boolean;
  readonly conditionalChecks?: boolean;
  readonly nodeQueries?: readonly NativeNodeQueryRequest[] | string;
  readonly fumlEvaluations?: FumlLiteralRequest | string;
  readonly fumlExecution?: FumlExecutionRequest | string;
}

const facetIds = [
  'stored-properties', 'ownership', 'literal-multiplicity', 'reference-relations',
  'instance-slots', 'association-ends', 'property-semantics', 'operation-signatures',
  'classifier-features', 'call-signatures', 'port-semantics', 'template-semantics',
] as const;
type FacetStatus = 'pass-facet' | 'rejected' | 'inconclusive' | 'not-run';
type InspectionStatus = 'partial' | 'rejected' | 'inconclusive';
export interface NativeInspectionFacet {
  readonly id: typeof facetIds[number] | 'profile-applications';
  readonly status: FacetStatus;
}
export interface NativeUmlInspection {
  readonly format: 'inkstick.uml-inspection';
  readonly version: 1;
  readonly status: InspectionStatus;
  readonly nativeConformance: 'unverified';
  readonly fullModelValidation: false;
  readonly umlVersion?: SemanticUmlRelease;
  readonly counts?: { readonly resources: number; readonly elements: number };
  readonly facets: readonly NativeInspectionFacet[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly multiplicities: readonly (UmlModelIdentity & NativeMultiplicityResult)[];
  readonly templateTransfers?: readonly NativeTemplateTransfer[];
  readonly classifierCompositions?: readonly NativeClassifierComposition[];
  readonly propertySubsetting?: NativePropertySubsettingReport;
  readonly profileApplications?: NativeProfileApplicationReport;
  readonly taggedValues?: NativeProfileTagReport;
  readonly redefinitions?: NativeRedefinitionReport;
  readonly activities?: NativeActivityReport;
  readonly pins?: NativePinReport;
  readonly loops?: NativeLoopReport;
  readonly conditionals?: NativeConditionalReport;
  readonly nodeQueries?: readonly NativeNodeQueryResult[];
  readonly fumlEvaluations?: readonly FumlValueEvaluation[];
  readonly fumlLocus?: FumlLocusSnapshot;
  readonly fumlExecution?: FumlBehaviorExecution;
  readonly packageMergeTraits?: readonly NativePackageMergeTraitProjection[];
  readonly packageMergeExpansions?: readonly NativePackageMergeResult[];
  readonly valueQueries?: readonly NativeValueQueryResult[];
  readonly primitiveSlots?: readonly NativePrimitiveSlotReport[];
}

type ModelEvidence = Pick<NativeUmlInspection, 'primitiveSlots' | 'propertySubsetting' | 'profileApplications' |
  'taggedValues' | 'packageMergeTraits' | 'packageMergeExpansions' | 'templateTransfers' | 'classifierCompositions' | 'valueQueries' | 'redefinitions' | 'activities' |
  'pins' | 'loops' | 'conditionals' | 'nodeQueries' | 'fumlEvaluations' | 'fumlLocus' | 'fumlExecution'>;
type NativeFacetResult = {
  readonly status: 'pass-facet' | 'invalid' | 'inconclusive';
  readonly diagnostics: readonly SemanticDiagnostic[];
};

const uniqueDiagnostics = (diagnostics: readonly SemanticDiagnostic[]) =>
  [...new Map(diagnostics.map(d => [JSON.stringify(d), d])).values()];
const reportStatus = (statuses: readonly FacetStatus[]): InspectionStatus =>
  statuses.includes('rejected') ? 'rejected' : statuses.includes('inconclusive') ? 'inconclusive' : 'partial';
const facetStatus = (result: NativeFacetResult): FacetStatus => result.status === 'invalid' ? 'rejected' : result.status;
const errorStatus = (diagnostics: readonly SemanticDiagnostic[], allowUnsupported = false): 'inconclusive' | 'rejected' =>
  diagnostics.every(d => d.category === 'inconclusive' || (allowUnsupported && d.category === 'unsupported-capability'))
    ? 'inconclusive' : 'rejected';

function documentCounts(document: UmlModelDocument) {
  return {
    resources: document.resources.length,
    elements: document.resources.reduce((total, item) => total + item.elements.length, 0),
  };
}

/** Compose the selected semantic checks over the same passive UML document. */
export function inspectNativeUmlModel(input: unknown, options: NativeInspectionOptions = {}): NativeUmlInspection {
  const statuses = new Map<NativeInspectionFacet['id'], FacetStatus>(facetIds.map(id => [id, 'not-run']));
  const diagnostics: SemanticDiagnostic[] = [];
  const multiplicities: (UmlModelIdentity & NativeMultiplicityResult)[] = [];
  const evidence: { -readonly [K in keyof ModelEvidence]: ModelEvidence[K] } = {};
  const finish = (status: InspectionStatus, document?: UmlModelDocument): NativeUmlInspection => immutableData({
    format: 'inkstick.uml-inspection', version: 1, status, nativeConformance: 'unverified',
    fullModelValidation: false,
    ...(document ? { umlVersion: document.umlVersion, counts: documentCounts(document) } : {}),
    facets: [...statuses].map(([id, status]) => ({ id, status })),
    diagnostics: uniqueDiagnostics(diagnostics),
    multiplicities,
    ...evidence,
  });

  let document: UmlModelDocument;
  let transfers: readonly UmlModelReference[] | undefined;
  let compositions: readonly UmlModelReference[] | undefined;
  let values: readonly NativeValueQueryRequest[] | undefined;
  let traitPairs: readonly NativePackageMergeTraitRequest[] | undefined;
  let expansions: readonly NativePackageMergeExpansionQuery[] | undefined;
  let nodeRequests: readonly NativeNodeQueryRequest[] | undefined;
  let fumlRequest: FumlLiteralRequest | undefined;
  let executionRequest: FumlExecutionRequest | undefined;
  const checkBoolean = (key: keyof NativeInspectionOptions, code: string, hint: string) => {
    if (options[key] !== undefined && typeof options[key] !== 'boolean') {
      throw new SemanticDataError([{
        severity: 'error', category: 'malformed-transport', code,
        path: '/options/' + key, message: key + ' must be a Boolean.', hint,
      }]);
    }
  };
  try {
    if (options.fumlExecution !== undefined) executionRequest = parseFumlExecutionRequest(options.fumlExecution);
    if (options.fumlEvaluations !== undefined) fumlRequest = parseFumlLiteralRequest(options.fumlEvaluations);
    checkBoolean('conditionalChecks', 'invalid-conditional-check-option', 'Use true for the explicit native Conditional/Clause report.');
    checkBoolean('loopChecks', 'invalid-loop-check-option', 'Use true for the explicit native Loop report.');
    if (options.nodeQueries !== undefined) nodeRequests = parseNativeNodeQueryRequests(options.nodeQueries);
    checkBoolean('pinChecks', 'invalid-pin-check-option', 'Use true to request the explicit native Pin report.');
    checkBoolean('controlNodeChecks', 'invalid-control-node-check-option', 'Use true to request the explicit native control-node rules.');
    checkBoolean('activityChecks', 'invalid-activity-check-option', 'Use true to request the explicit native Activity report.');
    if (options.valueQueries !== undefined) values = parseNativeValueQueryRequests(options.valueQueries);
    checkBoolean('redefinitionChecks', 'invalid-redefinition-check-option', 'Use true to request the explicit native report.');
    if (options.packageMergeExpansions !== undefined) expansions = parseNativePackageMergeExpansionQueries(options.packageMergeExpansions);
    if (options.packageMergeTraits !== undefined) traitPairs = parseNativePackageMergeTraitRequests(options.packageMergeTraits);
    if (options.classifierCompositions !== undefined) {
      compositions = parseNativeClassifierCompositionRequests(options.classifierCompositions);
      evidence.classifierCompositions = [];
    }
    if (options.templateTransfers !== undefined) {
      transfers = parseNativeTemplateTransferRequests(options.templateTransfers);
      evidence.templateTransfers = [];
    }
    document = new SemanticResourceRepository(parseUmlModelJson(input, options)).snapshot();
  } catch (error) {
    if (!(error instanceof SemanticDataError)) throw error;
    diagnostics.push(...error.diagnostics);
    return finish(errorStatus(error.diagnostics));
  }
  if (!hasNativeStructuralPolicy(document.umlVersion)) {
    diagnostics.push({
      severity: 'error', category: 'unsupported-capability', code: 'native-semantic-policy-unavailable',
      path: '/umlVersion', message: 'Semantic inspection policy is unavailable for native UML ' + document.umlVersion + '.',
      hint: 'Use its exact metadata/record API or an implemented semantic policy.',
    });
    return finish('rejected', document);
  }

  const check = (
    id: NativeInspectionFacet['id'], run: () => FacetStatus, allowUnsupported = false,
  ) => {
    try {
      statuses.set(id, run());
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
      statuses.set(id, errorStatus(error.diagnostics, allowUnsupported));
    }
  };
  const capture = (result: NativeFacetResult): FacetStatus => {
    diagnostics.push(...result.diagnostics);
    return facetStatus(result);
  };

  if (document.profileData) statuses.set('profile-applications', 'not-run');
  check('stored-properties', () => {
    const result = new NativeStoredPropertyIndex(document).inspect();
    diagnostics.push(...result.diagnostics);
    return result.status === 'pass-facet' ? 'pass-facet' : 'rejected';
  });
  check('ownership', () => {
    const ownership = new NativeOwnershipIndex(document);
    assertNativePackageMergeTopology(ownership.document, id => ownership.ownerOf(id), options.maxClassifierSteps);
    return 'pass-facet';
  });
  let relations: NativeReferenceRelations | undefined;
  check('literal-multiplicity', () => {
    const index = new NativeMultiplicityIndex(document);
    const catalog = getUmlMetamodelCatalog(document.umlVersion);
    for (const resource of document.resources) {
      for (const element of resource.elements) {
        if (!catalog.isSubtypeOf(element.metaclass, 'MultiplicityElement')) continue;
        const identity = { resource: resource.uri, ref: element.id };
        const result = index.inspect(identity);
        multiplicities.push({ ...identity, ...result });
        diagnostics.push(...result.diagnostics);
      }
    }
    if (multiplicities.some(item => item.status === 'invalid')) return 'rejected';
    return multiplicities.some(item => item.status === 'inconclusive') ? 'inconclusive' : 'pass-facet';
  });
  check('reference-relations', () => {
    relations = new NativeReferenceRelations(document, { maxFacts: options.maxReferenceFacts });
    return 'pass-facet';
  });
  const relationIndex = relations as NativeReferenceRelations | undefined;
  const budget = { maxSteps: options.maxClassifierSteps };
  if (relationIndex) {
    let instances: NativeInstanceIndex | undefined;
    check('instance-slots', () => {
      instances = new NativeInstanceIndex(relationIndex, { maxClassifierSteps: options.maxClassifierSteps });
      const result = instances.inspect();
      if (result.primitiveSlots) evidence.primitiveSlots = result.primitiveSlots;
      return capture(result);
    });
    if (instances) {
      const { classifiers } = instances;
      check('association-ends', () => capture(new NativeAssociationIndex(classifiers, budget).inspect()));
    }
    check('property-semantics', () => {
      const result = new NativePropertyIndex(relationIndex, budget).inspect();
      if (result.subsetting) evidence.propertySubsetting = result.subsetting;
      return capture(result);
    });
    check('operation-signatures', () => capture(new NativeOperationIndex(relationIndex, budget).inspect()));
    check('classifier-features', () => capture(new NativeClassifierIndex(relationIndex, budget).inspectFeatures()));
    if (instances) {
      const { classifiers } = instances;
      let calls: NativeCallActionIndex | undefined;
      check('call-signatures', () => {
        calls = new NativeCallActionIndex(classifiers, budget);
        return capture(calls.inspect());
      });
      check('port-semantics', () => capture((calls?.ports ?? new NativePortIndex(classifiers, budget)).inspect()));
      check('template-semantics', () => {
        const index = new NativeTemplateIndex(classifiers, { ...budget, maxTemplateBindings: options.maxTemplateBindings });
        const status = capture(index.inspect());
        if (status !== 'pass-facet') return status;
        const limits = { maxSteps: options.maxTemplateTransferSteps };
        if (compositions) evidence.classifierCompositions = compositions.map(reference =>
          index.classifierComposition(reference, undefined, limits));
        if (transfers) evidence.templateTransfers = transfers.map(reference => index.transfer(reference, undefined, limits));
        return status;
      }, true);
    }
  }
  if (document.profileData) {
    check('profile-applications', () => {
      const index = new NativeProfileApplicationIndex(document, { ...budget, maxReferenceFacts: options.maxReferenceFacts });
      evidence.profileApplications = index.inspect();
      evidence.taggedValues = index.tags.inspect();
      diagnostics.push(...evidence.profileApplications.diagnostics);
      return evidence.profileApplications.diagnostics.length ? errorStatus(evidence.profileApplications.diagnostics) : 'pass-facet';
    });
  }
  const selected: FacetStatus[] = [];
  if (traitPairs && relationIndex) {
    try {
      const index = new NativePackageMergeIndex(relationIndex, budget);
      evidence.packageMergeTraits = traitPairs.map(({ receiving, merged }) => index.matchedCharacteristics(receiving, merged));
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
      selected.push(errorStatus(error.diagnostics, true));
    }
  }
  if (expansions && relationIndex) {
    try {
      const index = new NativePackageMergeIndex(relationIndex, budget);
      evidence.packageMergeExpansions = expansions.map(request => {
        if (!('receiving' in request)) return index.expand(request);
        const options = { typeChoices: request.typeChoices ?? [] };
        return request.mode === 'normalize' ? index.normalize(request.receiving, options) : index.expand(request.receiving, options);
      });
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
      selected.push(errorStatus(error.diagnostics, true));
    }
  }
  const checkSelected = (run: () => NativeFacetResult | void) => {
    try {
      const result = run();
      if (result) selected.push(capture(result));
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
      selected.push(errorStatus(error.diagnostics, true));
    }
  };
  if (executionRequest) {
    const { behavior, inputs, context, ...environment } = executionRequest;
    checkSelected(() => {
      const executor = new NativeFumlActivityExecutor(relationIndex ?? document, {
        ...environment,
        ...(options.maxClassifierSteps === undefined ? {} : { maxSteps: options.maxClassifierSteps }),
        ...(options.maxReferenceFacts === undefined ? {} : { maxReferenceFacts: options.maxReferenceFacts }),
      });
      evidence.fumlExecution = executor.executeBehavior(behavior, inputs ?? [], context ?? null);
    });
  }
  if (fumlRequest) {
    const { values, locus, ...environment } = fumlRequest;
    const limits = {
      ...environment,
      ...(options.maxClassifierSteps === undefined ? {} : { maxSteps: options.maxClassifierSteps }),
      ...(options.maxReferenceFacts === undefined ? {} : { maxReferenceFacts: options.maxReferenceFacts }),
    };
    checkSelected(() => {
      if (locus) {
        const evaluation = new NativeFumlLocusEvaluator(relationIndex ?? document, { ...limits, locus }).evaluateMany(values);
        evidence.fumlEvaluations = evaluation.evaluations;
        evidence.fumlLocus = evaluation.locus;
      } else {
        evidence.fumlEvaluations = new NativeFumlValueEvaluator(relationIndex ?? document, limits).evaluateMany(values);
      }
    });
  }
  if (relationIndex) {
    if (options.conditionalChecks) checkSelected(() =>
      evidence.conditionals = new NativeConditionalIndex(relationIndex, budget).inspect());
    if (options.loopChecks) checkSelected(() =>
      evidence.loops = new NativeLoopIndex(relationIndex, budget).inspect());
    if (nodeRequests) checkSelected(() => {
      evidence.nodeQueries = new NativePinIndex(relationIndex, budget).queryMany(nodeRequests);
    });
  }
  if (values) {
    try {
      evidence.valueQueries = new NativeValueSpecificationIndex(relationIndex ?? document, budget).queryMany(values);
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
      selected.push(errorStatus(error.diagnostics, true));
    }
  }
  if (options.redefinitionChecks && relationIndex) {
    try {
      evidence.redefinitions = new NativeRedefinitionIndex(relationIndex, budget).inspect();
      selected.push(capture(evidence.redefinitions));
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
      selected.push(errorStatus(error.diagnostics, true));
    }
  }
  if (relationIndex) {
    if (options.activityChecks || options.controlNodeChecks) checkSelected(() =>
      evidence.activities = new NativeActivityIndex(relationIndex, {
        ...budget, controlNodeChecks: options.controlNodeChecks,
      }).inspect());
    if (options.pinChecks) checkSelected(() =>
      evidence.pins = new NativePinIndex(relationIndex, budget).inspect());
  }
  return finish(reportStatus([...statuses.values(), ...selected]), document);
}

export interface NativeWorkspaceInspection {
  readonly format: 'inkstick.uml-workspace-inspection';
  readonly version: 1;
  readonly status: InspectionStatus;
  readonly nativeConformance: 'unverified';
  readonly fullModelValidation: false;
  readonly model?: NativeUmlInspection;
  readonly facets: readonly { readonly id: 'native-model' | 'view-bindings'; readonly status: FacetStatus }[];
  readonly diagnostics: readonly SemanticDiagnostic[];
  readonly counts?: { readonly resources: number; readonly elements: number; readonly views: number; readonly occurrences: number };
}
export type NativeSemanticInspection = NativeUmlInspection | NativeWorkspaceInspection | UmlDiagramInspection | UmlMetamodelSourceInspection;

function inspectWorkspace(input: unknown, options: NativeInspectionOptions): NativeWorkspaceInspection {
  const base = {
    format: 'inkstick.uml-workspace-inspection', version: 1, nativeConformance: 'unverified', fullModelValidation: false,
  } as const;
  const facets: NativeWorkspaceInspection['facets'][number][] = [
    { id: 'native-model', status: 'not-run' }, { id: 'view-bindings', status: 'not-run' },
  ];
  let workspace: UmlModelWorkspace;
  try {
    workspace = parseUmlWorkspaceJson(input, options);
  } catch (error) {
    if (!(error instanceof SemanticDataError)) throw error;
    return immutableData({ ...base, status: 'rejected', facets, diagnostics: error.diagnostics });
  }
  const model = inspectNativeUmlModel(workspace.model, options);
  const diagnostics = model.diagnostics.map(d => ({ ...d, path: '/model' + d.path }));
  facets[0] = { id: 'native-model', status: model.status === 'partial' ? 'pass-facet' : model.status };
  if (model.status !== 'rejected') {
    try {
      new SemanticWorkspaceBindings(workspace, {
        maxReferenceFacts: options.maxReferenceFacts, maxClassifierSteps: options.maxClassifierSteps,
        maxTemplateBindings: options.maxTemplateBindings,
      });
      facets[1] = { id: 'view-bindings', status: 'pass-facet' };
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      diagnostics.push(...error.diagnostics);
      facets[1] = { id: 'view-bindings', status: errorStatus(error.diagnostics) };
    }
  }
  return immutableData({
    ...base, status: reportStatus(facets.map(facet => facet.status)), model, facets,
    diagnostics: uniqueDiagnostics(diagnostics),
    counts: {
      ...documentCounts(workspace.model), views: workspace.views.length,
      occurrences: workspace.views.reduce((total, item) => total + item.occurrences.length, 0),
    },
  });
}

/** Use the explicit versioned carrier to select the inspection rules. */
export function inspectNativeDocument(
  input: unknown, options: NativeInspectionOptions & { readonly diagramRules?: boolean } = {},
): NativeSemanticInspection {
  let value: unknown;
  try {
    value = readSemanticJson(input, options);
  } catch (error) {
    if (!(error instanceof SemanticDataError)) throw error;
    return inspectNativeUmlModel(input, options);
  }
  const format = value && typeof value === 'object' ? Object.getOwnPropertyDescriptor(value, 'format') : undefined;
  if (format && !('value' in format)) return inspectNativeUmlModel(undefined, options);
  if (format?.value === 'inkstick.uml-source-query') {
    const unsupported = Object.entries(options).filter(
      ([key, value]) => value !== undefined && !['sourceName', 'maxClassifierSteps'].includes(key),
    );
    if (unsupported.length) {
      const report = inspectUmlMetamodelSource(value, {
        sourceName: options.sourceName,
        maxSteps: options.maxClassifierSteps,
      });
      return immutableData({
        ...report,
        status: 'rejected',
        diagnostics: [
          ...report.diagnostics,
          ...unsupported.map(([key]) => ({
            severity: 'error' as const,
            category: 'unsupported-capability' as const,
            code: 'source-inspection-option-unavailable',
            path: '/options/' + key,
            message: 'Unmerged source reflection does not implement ' + key + ' model analysis.',
            hint: 'Use only sourceName and maxClassifierSteps for source queries.',
          })),
        ],
      });
    }
    return inspectUmlMetamodelSource(value, {
      sourceName: options.sourceName,
      maxSteps: options.maxClassifierSteps,
    });
  }
  if (options.diagramRules !== undefined && typeof options.diagramRules !== 'boolean') {
    return diagramInspectionFailure([{
      severity: 'error', category: 'malformed-transport', code: 'invalid-diagram-rule-option',
      path: '/options/diagramRules', message: 'diagramRules must be a Boolean.', hint: 'Use true for explicit rule checks.',
    }]);
  }
  if (format?.value === 'inkstick.uml-diagrams') {
    const unsupported = Object.entries(options).filter(([key, selection]) =>
      selection !== undefined && !['sourceName', 'maxClassifierSteps', 'maxReferenceFacts', 'diagramRules'].includes(key));
    if (unsupported.length) return diagramInspectionFailure(unsupported.map(([key]) => ({
      severity: 'error', category: 'unsupported-capability', code: 'diagram-inspection-option-unavailable',
      path: '/options/' + key, message: 'This diagram format does not implement the ' + key + ' analysis request.',
      hint: 'Inspect the standalone semantic model for native model queries.',
    })));
    return inspectUmlDiagramDocument(value, {
      sourceName: options.sourceName, maxSteps: options.maxClassifierSteps,
      maxFacts: options.maxReferenceFacts, checkRules: options.diagramRules,
    });
  }
  const base = format?.value === 'inkstick.uml-workspace' ? inspectWorkspace(value, options) : inspectNativeUmlModel(value, options);
  if (!options.diagramRules) return base;
  return immutableData({
    ...base, status: 'rejected',
    diagnostics: [...base.diagnostics, {
      severity: 'error', category: 'unsupported-capability', code: 'diagram-rules-format-required',
      path: '/options/diagramRules', message: 'Native UMLDI rules require inkstick.uml-diagrams.',
      hint: 'Use the explicit native diagram document format.',
    }],
  });
}
