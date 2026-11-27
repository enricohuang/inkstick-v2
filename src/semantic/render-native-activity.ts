import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from '../render/backend.js';
import { projectNativeActivityView, type NativeActivityViewOptions, type NativeActivityViewProjection } from './project-activity.js';
import type { UmlModelWorkspace } from './workspace.js';

export type NativeActivityRenderOptions = NativeActivityViewOptions & Pick<RenderOptions, 'renderer'>;
export interface NativeActivityRenderResult {
  readonly projection: NativeActivityViewProjection;
  readonly image: RenderResult;
}

export async function renderNativeActivityView(
  workspace: UmlModelWorkspace, viewId: string, options: NativeActivityRenderOptions,
): Promise<NativeActivityRenderResult> {
  const projection = projectNativeActivityView(workspace, viewId, options);
  const image = await render(projection.diagram, { renderer: options.renderer });
  return { projection, image };
}
