import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from '../render/backend.js';
import { projectNativeClassView, type NativeClassViewOptions, type NativeClassViewProjection } from './project-class.js';
import type { UmlModelWorkspace } from './workspace.js';

export type NativeClassRenderOptions = NativeClassViewOptions & Pick<RenderOptions, 'renderer'>;
export interface NativeClassRenderResult {
  readonly projection: NativeClassViewProjection;
  readonly image: RenderResult;
}

export async function renderNativeClassView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeClassRenderOptions = {},
): Promise<NativeClassRenderResult> {
  const projection = projectNativeClassView(workspace, viewId, options);
  const image = await render(projection.diagram, { renderer: options.renderer });
  return { projection, image };
}
