import { prepareNativeStateViewArtifacts } from './state-view-artifacts.js';
import type { NativeStateViewOptions } from './project-state.js';
import type { UmlModelIdentity } from './ownership.js';
import { renderNativeActivityView, type NativeActivityRenderOptions } from './render-native-activity.js';
import { SemanticDataError } from './resources.js';
import {
  packNativeViewArtifacts, prepareNativeClassViewArtifacts, type NativeViewArtifactOptions, type NativeViewArtifactSet,
} from './view-artifacts.js';
import { parseUmlWorkspaceJson } from './workspace.js';

export type NativeActivityArtifactOptions = NativeActivityRenderOptions & {
  readonly format?: 'svg' | 'png';
  readonly sourceName?: string;
};
export type NativeSemanticViewArtifactOptions = NativeViewArtifactOptions & {
  readonly activity?: UmlModelIdentity;
  readonly maxActivitySteps?: number;
  readonly stateMachine?: UmlModelIdentity;
  readonly maxStateSteps?: number;
  readonly regionLayout?: NativeStateViewOptions['regionLayout'];
};

const activityOptions = new Set([
  'activity', 'maxActivitySteps', 'maxReferenceFacts', 'profileDisplay', 'direction', 'theme', 'seed',
  'renderer', 'format', 'sourceName',
]);

function unavailable(code: string, path: string, message: string, hint: string): never {
  throw new SemanticDataError([{ severity: 'error', category: 'unsupported-capability', code, path, message, hint }]);
}

export async function prepareNativeActivityViewArtifacts(
  input: unknown, viewId: string, options: NativeActivityArtifactOptions,
): Promise<NativeViewArtifactSet> {
  const outside = Object.entries(options ?? {}).find(([key, value]) => value !== undefined && !activityOptions.has(key));
  if (outside) unavailable(
    'native-activity-option-scope', '/options/' + outside[0], 'The selected option is outside native Activity projection.',
    'Use the Activity identity,work/reference limits and common renderer options;Class-only feature flags apply to the default Class adapter.',
  );
  const format = options?.format ?? 'svg';
  if (format !== 'svg' && format !== 'png') unavailable(
    'native-artifact-format-unavailable', '/options/format', 'Native Activity artifact format is not implemented.',
    'Select svg or png;canonical workspace and projection sidecars remain included.',
  );
  const workspace = parseUmlWorkspaceJson(input, { sourceName: options?.sourceName });
  return packNativeViewArtifacts(await renderNativeActivityView(workspace, viewId, options), viewId, format);
}

export async function prepareNativeSemanticViewArtifacts(
  input: unknown, viewId: string, options: NativeSemanticViewArtifactOptions = {},
): Promise<NativeViewArtifactSet> {
  const { activity, maxActivitySteps, stateMachine, maxStateSteps, regionLayout, ...classOptions } = options;
  if (options.umlDi !== undefined && (activity !== undefined || stateMachine !== undefined)) unavailable(
    'structural-umldi-option-scope', '/options/umlDi', 'The UMLDIbridge supports the default structural Class adapter only.',
    'Omit behavioral selections for structural UMLDI;behavioral/style/pixel-equivalence interchange is not supported.',
  );
  if (activity !== undefined && stateMachine !== undefined) {
    throw new SemanticDataError([{
      severity: 'error', category: 'malformed-transport', code: 'native-view-selection-conflict', path: '/options',
      message: 'Select one explicit native view family.', hint: 'Provide activity or stateMachine per request.',
    }]);
  }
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
