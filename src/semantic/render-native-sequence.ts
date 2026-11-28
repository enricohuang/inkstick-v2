import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from '../render/backend.js';
import { projectNativeSequenceView, type NativeSequenceViewOptions, type NativeSequenceViewProjection } from './project-sequence.js';
import type { UmlModelWorkspace } from './workspace.js';

export type NativeSequenceRenderOptions = NativeSequenceViewOptions & Pick<RenderOptions, 'renderer'>;
export interface NativeSequenceRenderResult {
  readonly projection: NativeSequenceViewProjection;
  readonly image: RenderResult;
}

export async function renderNativeSequenceView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeSequenceRenderOptions,
): Promise<NativeSequenceRenderResult> {
  const projection = projectNativeSequenceView(workspace, viewId, options);
  return { projection, image: await render(projection.diagram, { renderer: options.renderer }) };
}
