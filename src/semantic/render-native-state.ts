import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from '../render/backend.js';
import { projectNativeStateView, type NativeStateViewOptions, type NativeStateViewProjection } from './project-state.js';
import type { UmlModelWorkspace } from './workspace.js';

export type NativeStateRenderOptions = NativeStateViewOptions & Pick<RenderOptions, 'renderer'>;
export interface NativeStateRenderResult {
  readonly projection: NativeStateViewProjection;
  readonly image: RenderResult;
}

export async function renderNativeStateView(
  workspace: UmlModelWorkspace, viewId: string, options: NativeStateRenderOptions,
): Promise<NativeStateRenderResult> {
  const projection = projectNativeStateView(workspace, viewId, options);
  const image = await render(projection.diagram, { renderer: options.renderer });
  return { projection, image };
}
