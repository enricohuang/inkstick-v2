import { renderNativeActivityView, type NativeActivityRenderOptions } from './render-native-activity.js';
import { SemanticDataError } from './resources.js';
import {
  packNativeViewArtifacts, type NativeViewArtifactSet,
} from './view-artifacts.js';
import { parseUmlWorkspaceJson } from './workspace.js';

export type NativeActivityArtifactOptions = NativeActivityRenderOptions & {
  readonly format?: 'svg' | 'png';
  readonly sourceName?: string;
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
