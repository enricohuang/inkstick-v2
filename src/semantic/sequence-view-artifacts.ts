import { renderNativeSequenceView } from './render-native-sequence.js';
import { prepareInteractionViewArtifacts, type NativeInteractionArtifactOptions } from './interaction-view-artifacts.js';
import type { NativeViewArtifactSet } from './view-artifacts.js';

export type NativeSequenceArtifactOptions = NativeInteractionArtifactOptions;

export function prepareNativeSequenceViewArtifacts(
  input: unknown, viewId: string, options: NativeSequenceArtifactOptions,
): Promise<NativeViewArtifactSet> {
  return prepareInteractionViewArtifacts('Sequence', input, viewId, options, renderNativeSequenceView);
}
