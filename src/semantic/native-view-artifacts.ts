import type { UmlModelIdentity } from './ownership.js';
import type { NativeStateViewOptions } from './project-state.js';
import { SemanticDataError } from './resources.js';
import { prepareNativeActivityViewArtifacts } from './activity-view-artifacts.js';
import { prepareNativeStateViewArtifacts } from './state-view-artifacts.js';
import { prepareNativeSequenceViewArtifacts } from './sequence-view-artifacts.js';
import { parseUmlWorkspaceJson } from './workspace.js';
import { prepareNativeTimingViewArtifacts } from './timing-view-artifacts.js';
import { prepareNativeClassViewArtifacts, type NativeViewArtifactOptions, type NativeViewArtifactSet } from './view-artifacts.js';

export type NativeSemanticViewArtifactOptions = NativeViewArtifactOptions & {
  readonly activity?: UmlModelIdentity;
  readonly maxActivitySteps?: number;
  readonly stateMachine?: UmlModelIdentity;
  readonly maxStateSteps?: number;
  readonly regionLayout?: NativeStateViewOptions['regionLayout'];
  readonly interaction?: UmlModelIdentity;
  readonly maxInteractionSteps?: number;
};

function unavailable(code: string, path: string, message: string, hint: string): never {
  throw new SemanticDataError([{ severity: 'error', category: 'unsupported-capability', code, path, message, hint }]);
}

export async function prepareNativeSemanticViewArtifacts(
  input: unknown, viewId: string, options: NativeSemanticViewArtifactOptions = {},
): Promise<NativeViewArtifactSet> {
  const {
    activity, maxActivitySteps, stateMachine, maxStateSteps, regionLayout, interaction, maxInteractionSteps, ...classOptions
  } = options;
  const families = [activity, stateMachine, interaction].filter(identity => identity !== undefined);
  if (options.umlDi !== undefined && families.length) unavailable(
    'structural-umldi-option-scope', '/options/umlDi', 'The UMLDIbridge supports the default structural Class adapter only.',
    'Omit behavioral selections for structural UMLDI;behavioral/style/pixel-equivalence interchange is not supported.',
  );
  if (families.length > 1) {
    throw new SemanticDataError([{
      severity: 'error', category: 'malformed-transport', code: 'native-view-selection-conflict', path: '/options',
      message: 'Select one explicit native view family.', hint: 'Provide activity, stateMachine or interaction per request.',
    }]);
  }
  if (interaction !== undefined) {
    const workspace = parseUmlWorkspaceJson(input, { sourceName: options.sourceName });
    const kind = workspace.views.find(view => view.id === viewId)?.kind;
    const prepare = kind === 'timing' ? prepareNativeTimingViewArtifacts : prepareNativeSequenceViewArtifacts;
    return prepare(workspace, viewId, {
      ...classOptions, interaction, maxInteractionSteps,
      ...(maxActivitySteps === undefined ? {} : { maxActivitySteps }),
      ...(maxStateSteps === undefined ? {} : { maxStateSteps }),
      ...(regionLayout === undefined ? {} : { regionLayout }),
    });
  }
  if (maxInteractionSteps !== undefined) unavailable(
    'native-sequence-option-scope', '/options/maxInteractionSteps', 'Interaction work limits require an explicit Interaction selection.',
    'Provide the qualified interaction identity or omit the Interaction-only limit.',
  );
  if (stateMachine !== undefined) {
    return prepareNativeStateViewArtifacts(input, viewId, {
      ...classOptions, stateMachine, maxStateSteps, regionLayout,
      ...(maxActivitySteps === undefined ? {} : { maxActivitySteps }),
    });
  }
  if (maxStateSteps !== undefined || regionLayout !== undefined) unavailable(
    'native-state-option-scope', '/options', 'State work/layout options require an explicit StateMachine selection.',
    'Provide stateMachine or omit State-only options.',
  );
  if (activity !== undefined) {
    return prepareNativeActivityViewArtifacts(input, viewId, { ...classOptions, activity, maxActivitySteps });
  }
  if (maxActivitySteps !== undefined) unavailable(
    'native-activity-option-scope', '/options/maxActivitySteps', 'Activity work limits require an explicit Activity selection.',
    'Provide the qualified activity identity or omit the Activity-only limit for the default Class adapter.',
  );
  return prepareNativeClassViewArtifacts(input, viewId, classOptions);
}
