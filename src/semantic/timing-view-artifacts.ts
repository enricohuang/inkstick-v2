import { renderNativeTimingView } from './render-native-timing.js';
import { prepareInteractionViewArtifacts, type NativeInteractionArtifactOptions } from './interaction-view-artifacts.js';
import type { NativeViewArtifactSet } from './view-artifacts.js';

export type NativeTimingArtifactOptions = NativeInteractionArtifactOptions;

export function prepareNativeTimingViewArtifacts(
  input: unknown, viewId: string, options: NativeTimingArtifactOptions,
): Promise<NativeViewArtifactSet> {
  return prepareInteractionViewArtifacts('Timing', input, viewId, options, renderNativeTimingView);
}
