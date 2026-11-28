import { renderNativeStateView, type NativeStateRenderOptions } from './render-native-state.js';
import { parseUmlWorkspaceJson } from './workspace.js';
import { SemanticDataError } from './resources.js';
import { packNativeViewArtifacts, type NativeViewArtifactSet } from './view-artifacts.js';
export type NativeStateArtifactOptions = NativeStateRenderOptions & {
  readonly format?: 'svg' | 'png';
  readonly sourceName?: string;
};
const keys = new Set([
  'profileDisplay',
  'stateMachine',
  'maxStateSteps',
  'regionLayout',
  'maxReferenceFacts',
  'direction',
  'theme',
  'seed',
  'renderer',
  'format',
  'sourceName',
]);
/** Explicit State selection prepares the entire immutable artifact set before publication. */
export async function prepareNativeStateViewArtifacts(
  input: unknown,
  viewId: string,
  options: NativeStateArtifactOptions,
): Promise<NativeViewArtifactSet> {
  const wrong = Object.entries(options ?? {}).find(([k, v]) => v !== undefined && !keys.has(k));
  if (wrong)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-state-option-scope',
        path: '/options/' + wrong[0],
        message: 'The selected option is outside native StateMachine projection.',
        hint: 'Use stateMachine,State work/Region layout and common renderer options;Class/Activity-only options select their own adapters.',
      },
    ]);
  const format = options?.format ?? 'svg';
  if (format !== 'svg' && format !== 'png')
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'native-artifact-format-unavailable',
        path: '/options/format',
        message: 'Unsupported native State image format.',
        hint: 'Select svg or png;canonical workspace and projection sidecars are always included.',
      },
    ]);
  const workspace = parseUmlWorkspaceJson(input, { sourceName: options?.sourceName }),
    result = await renderNativeStateView(workspace, viewId, options);
  return packNativeViewArtifacts(result, viewId, format);
}
