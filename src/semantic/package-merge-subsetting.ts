import {
  NativePropertySubsettingIndex,
  type NativePropertySubsettingDecision,
  type NativePropertySubsettingReport,
} from './property-subsetting.js';
import { nativeDerivedUnionFlagFailures } from './property-derived-union.js';
import { immutableData } from './immutable.js';
import {
  SemanticDataError,
  SemanticReferenceIndex,
  type UmlModelDocument,
  type UmlModelReference,
  type SemanticDiagnostic,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
export interface NativePackageMergeSubsettingResolution {
  readonly element: UmlModelIdentity;
  readonly origins: readonly UmlModelIdentity[];
  readonly sourceTargets: readonly {
    readonly element: UmlModelIdentity;
    readonly targets: readonly UmlModelIdentity[];
    readonly derivedUnionTargets: readonly UmlModelIdentity[];
  }[];
  readonly resultTargets: readonly UmlModelIdentity[];
  readonly sourceChecks: readonly NativePropertySubsettingDecision[];
  readonly resultChecks: readonly NativePropertySubsettingDecision[];
  readonly transformation: '12.2.3.6/T5';
  readonly scope: 'matched-properties-static-subsetting';
  readonly fullDerivedUnionSemantics: false;
  readonly constraintCompatibilityChecked: false;
}
/** Shared static engine plus the existing union flag invariants on selected
 * Properties and their targets. Canonical transport alone does not prove these. */
export function inspectMergeSubsettings(
  document: UmlModelDocument,
  subjects: readonly UmlModelReference[],
  options: {
    maxSteps: number;
    consumeWork: (id: UmlModelIdentity) => void;
    diagnostic: (d: SemanticDiagnostic) => SemanticDiagnostic;
  },
): NativePropertySubsettingReport {
  const index = new NativePropertySubsettingIndex(document, {
      maxSteps: options.maxSteps,
      consumeWork: options.consumeWork,
    }),
    report = index.inspectReferences(subjects),
    references = new SemanticReferenceIndex(document),
    selected = new Map<string, UmlModelIdentity>();
  for (const ref of [...subjects, ...report.decisions.map((d) => d.target)]) {
    const result = references.resolve(ref);
    if (!result.ok) throw new SemanticDataError([options.diagnostic(result.diagnostic)]);
    const id = immutableData(result.target);
    selected.set(JSON.stringify([id.resource, id.ref]), id);
  }
  const diagnostics = [...report.diagnostics];
  try {
    for (const id of selected.values()) {
      options.consumeWork(id);
      const r = document.resources.findIndex((r) => r.uri === id.resource),
        e = document.resources[r]!.elements.findIndex((e) => e.id === id.ref),
        element = document.resources[r]!.elements[e]!;
      for (const f of nativeDerivedUnionFlagFailures(element))
        diagnostics.push({
          severity: 'error',
          category: 'invalid-model',
          code: f.code,
          path: '/resources/' + r + '/elements/' + e + '/properties/' + f.field,
          resourceUri: id.resource,
          elementId: id.ref,
          message: f.message,
          hint: 'Repair the native derived-union flags before combining the Property;no result was published.',
        });
    }
  } catch (error) {
    if (!(error instanceof SemanticDataError)) throw error;
    diagnostics.push(...error.diagnostics);
  }
  if (diagnostics.length) throw new SemanticDataError(diagnostics.map(options.diagnostic));
  return report;
}
