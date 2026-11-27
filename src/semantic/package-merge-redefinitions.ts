import type { UmlMetamodelCatalog, MetamodelProperty } from './catalog.js';
import {
  NativeRedefinitionIndex,
  type NativeRedefinitionReport,
  type NativeRedefinitionDecision,
} from './redefinitions.js';
import {
  SemanticDataError,
  type UmlModelDocument,
  type UmlModelReference,
  type SemanticDiagnostic,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
export interface NativePackageMergeRedefinitionResolution {
  readonly element: UmlModelIdentity;
  readonly origins: readonly UmlModelIdentity[];
  readonly sourceTargets: readonly {
    readonly element: UmlModelIdentity;
    readonly targets: readonly UmlModelIdentity[];
  }[];
  readonly resultTargets: readonly UmlModelIdentity[];
  readonly sourceChecks: readonly NativeRedefinitionDecision[];
  readonly resultChecks: readonly NativeRedefinitionDecision[];
  readonly scope: 'matched-elements-native-invariants';
  readonly fullRedefinitionSemantics: false;
  readonly constraintCompatibilityChecked: false;
}
/** Effective concrete roles and explicit assertions must reflect the same union. */
export function nativeRedefinitionRoles(
  catalog: UmlMetamodelCatalog,
  metaclass: string,
  spend: () => void,
): readonly MetamodelProperty[] {
  const contributes = (id: string): boolean => {
    const queue = [id],
      seen = new Set<string>();
    for (let at = 0; at < queue.length; at++) {
      spend();
      const next = queue[at]!;
      if (next === 'RedefinableElement-redefinedElement') return true;
      if (seen.has(next)) continue;
      seen.add(next);
      const p = catalog.propertyById(next);
      queue.push(...p.subsets, ...p.redefines);
    }
    return false;
  };
  return Object.freeze(catalog.properties(metaclass).filter((p) => contributes(p.definition.id)));
}
/** Both stages use the same native engine;only identity attribution differs. */
export function inspectMergeRedefinitions(
  document: UmlModelDocument,
  subjects: readonly UmlModelReference[],
  options: {
    maxSteps: number;
    consumeWork: (id: UmlModelIdentity) => void;
    diagnostic: (d: SemanticDiagnostic) => SemanticDiagnostic;
  },
): NativeRedefinitionReport {
  const report = new NativeRedefinitionIndex(document, {
    maxSteps: options.maxSteps,
    consumeWork: options.consumeWork,
  }).inspectReferences(subjects);
  if (report.diagnostics.length) throw new SemanticDataError(report.diagnostics.map(options.diagnostic));
  return report;
}
