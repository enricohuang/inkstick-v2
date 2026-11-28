import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from '../render/backend.js';
import { projectNativeTimingView, type NativeTimingViewOptions, type NativeTimingViewProjection } from './project-timing.js';
import type { UmlModelWorkspace } from './workspace.js';

export type NativeTimingRenderOptions = NativeTimingViewOptions & Pick<RenderOptions, 'renderer'>;
export interface NativeTimingRenderResult {
  readonly projection: NativeTimingViewProjection;
  readonly image: RenderResult;
}

export async function renderNativeTimingView(
  workspace: UmlModelWorkspace, viewId: string, options: NativeTimingRenderOptions,
): Promise<NativeTimingRenderResult> {
  const projection = projectNativeTimingView(workspace, viewId, options);
  return { projection, image: await render(projection.diagram, { renderer: options.renderer }) };
}
