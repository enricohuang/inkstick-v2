import { immutableData } from './immutable.js';
import { nativeStructuralTextPackageNestingLimit } from './native-text-structural.js';
import {
  nativeTextSequenceInteractionAlias,
  nativeTextSequenceFragmentNestingLimit,
} from './native-text-sequence.js';
export function getNativeUmlTextCapabilities() {
  return immutableData({
    nativeVersion: '2.5.1',
    entryPoint: 'compileNativeUmlText',
    explicitRequestVersionAndKind: true,
    implementedKinds: ['class', 'sequence'],
    structuralDeclarations: ['package', 'class', 'interface', 'datatype', 'enum'],
    typedMembers: true,
    literalBoundsAndDefaults: true,
    ordinaryBinaryAssociations: true,
    generalization: true,
    interfaceRealization: true,
    automaticView: true,
    sourceSpans: true,
    sharedLexParseAuthoringWork: true,
    sequence: true,
    sequenceMapping: {
      rootInteractionAlias: nativeTextSequenceInteractionAlias,
      messageArrows: { '->': 'synchCall', '-->': 'reply', '->>': 'asynchCall' },
      fragments: ['alt', 'opt', 'loop', 'par'],
      maximumParserFragmentNesting: nativeTextSequenceFragmentNestingLimit,
      guards: 'passive OpaqueExpression',
      sourceOrderLinearizations: true,
    },
    reconciliation: true,
    reconciliationEntryPoint: 'reconcileNativeUmlText',
    reconciliationPolicy: {
      nativeAliasDecisions: true,
      separateMessageEndBindings: true,
      unmentionedViewsRetained: true,
      allBehavioralFacetsValidated: false,
      uuidReconciliation: false,
    },
    cliMcp: true,
    passiveRequestOperations: ['compile-text', 'reconcile-text'],
    installedArchiveProof: 'docs/native-text-grammar-v1.txt',
    legacyParserChanged: false,
    maximumSourceCharacters: 1000000,
    maximumParserPackageNesting: nativeStructuralTextPackageNestingLimit,
    defaultMaxAuthoringSteps: 100000,
    sourceGrammar: 'docs/native-text-grammar-v1.txt',
    publicSourcePins: 'schema/semantic/native-text-sources-v1.json',
    fullPlantUmlCompatibility: false,
    fullModelValidation: false,
  } as const);
}
