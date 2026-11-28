import type { Diagram } from '../model.js';
import type { RenderResult } from '../render.js';
import type { RenderOptions } from '../render/backend.js';
import type { NativeInteractionOptions } from './native-interaction-context.js';
import type { NativeProfileDisplay } from './profile-captions.js';
import { SemanticDataError } from './resources.js';
import { packNativeViewArtifacts, type NativeViewArtifactSet } from './view-artifacts.js';
import { parseUmlWorkspaceJson, type UmlModelWorkspace } from './workspace.js';

export type NativeInteractionArtifactOptions = NativeInteractionOptions & Pick<RenderOptions, 'renderer'> & {
  readonly profileDisplay?: NativeProfileDisplay;
  readonly theme?: Diagram['theme'];
  readonly seed?: number;
  readonly format?: 'svg' | 'png';
  readonly sourceName?: string;
};
const optionsForInteraction = new Set([
  'profileDisplay', 'interaction', 'maxInteractionSteps', 'maxReferenceFacts',
  'theme', 'seed', 'renderer', 'format', 'sourceName',
]);

export async function prepareInteractionViewArtifacts(
  family: 'Sequence' | 'Timing',
  input: unknown,
  viewId: string,
  options: NativeInteractionArtifactOptions,
  render: (workspace: UmlModelWorkspace, viewId: string, options: NativeInteractionArtifactOptions) =>
    Promise<{ projection: { workspace: UmlModelWorkspace; diagram: Diagram }; image: RenderResult }>,
): Promise<NativeViewArtifactSet> {
  const outside = Object.entries(options ?? {}).find(([key, value]) => value !== undefined && !optionsForInteraction.has(key));
  if (outside) {
    const timing = family === 'Timing';
    throw new SemanticDataError([{
      severity: 'error', category: 'unsupported-capability',
      code: timing ? 'native-timing-option-scope' : 'native-sequence-option-scope',
      path: '/options/' + outside[0],
      message: `The selected option is outside native ${timing ? 'Timing' : 'Interaction'} projection.`,
      hint: timing
        ? 'Use interaction,Interaction work and common renderer options with an explicit kind:timing view.'
        : 'Use interaction,Interaction work and common renderer options;Class/Activity-only options select their own adapters.',
    }]);
  }
  const format = options?.format ?? 'svg';
  if (format !== 'svg' && format !== 'png') throw new SemanticDataError([{
    severity: 'error', category: 'unsupported-capability', code: 'native-artifact-format-unavailable', path: '/options/format',
    message: `Unsupported native ${family} image format.`,
    hint: 'Select svg or png;canonical workspace and projection sidecars are always included.',
  }]);
  const workspace = parseUmlWorkspaceJson(input, { sourceName: options?.sourceName });
  return packNativeViewArtifacts(await render(workspace, viewId, options), viewId, format);
}
