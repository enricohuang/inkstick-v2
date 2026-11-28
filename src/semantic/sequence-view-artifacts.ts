import { renderNativeSequenceView, type NativeSequenceRenderOptions } from './render-native-sequence.js';
import { SemanticDataError } from './resources.js';
import { packNativeViewArtifacts, type NativeViewArtifactSet } from './view-artifacts.js';
import { parseUmlWorkspaceJson } from './workspace.js';

export type NativeSequenceArtifactOptions = NativeSequenceRenderOptions & {
  readonly format?: 'svg' | 'png';
  readonly sourceName?: string;
};
const sequenceOptions = new Set([
  'profileDisplay', 'interaction', 'maxInteractionSteps', 'maxReferenceFacts',
  'theme', 'seed', 'renderer', 'format', 'sourceName',
]);

export async function prepareNativeSequenceViewArtifacts(
  input: unknown,
  viewId: string,
  options: NativeSequenceArtifactOptions,
): Promise<NativeViewArtifactSet> {
  const outside = Object.entries(options ?? {}).find(([key, value]) => value !== undefined && !sequenceOptions.has(key));
  if (outside) throw new SemanticDataError([{
    severity: 'error', category: 'unsupported-capability', code: 'native-sequence-option-scope', path: '/options/' + outside[0],
    message: 'The selected option is outside native Interaction projection.',
    hint: 'Use interaction,Interaction work and common renderer options;Class/Activity-only options select their own adapters.',
  }]);
  const format = options?.format ?? 'svg';
  if (format !== 'svg' && format !== 'png') throw new SemanticDataError([{
    severity: 'error', category: 'unsupported-capability', code: 'native-artifact-format-unavailable', path: '/options/format',
    message: 'Unsupported native Sequence image format.',
    hint: 'Select svg or png;canonical workspace and projection sidecars are always included.',
  }]);
  const workspace = parseUmlWorkspaceJson(input, { sourceName: options?.sourceName });
  return packNativeViewArtifacts(await renderNativeSequenceView(workspace, viewId, options), viewId, format);
}
