import { render, type RenderResult } from '../render.js';
import type { RenderOptions } from '../render/backend.js';
import type { GraphLayout } from '../render/graph.js';
import { projectNativeClassView, type NativeClassViewOptions, type NativeClassViewProjection } from './project-class.js';
import type { UmlModelWorkspace } from './workspace.js';
import {
  mapNativeStructuralUmlDiView, parseNativeStructuralUmlDiOptions,
  type NativeStructuralUmlDiOptions, type NativeStructuralUmlDiView,
} from './structural-umldi.js';

export type NativeClassRenderOptions = NativeClassViewOptions & Pick<RenderOptions, 'renderer'> & {
  readonly umlDi?: NativeStructuralUmlDiOptions;
};
export interface NativeClassRenderResult {
  readonly projection: NativeClassViewProjection;
  readonly image: RenderResult;
  readonly umlDi?: NativeStructuralUmlDiView;
}

export async function renderNativeClassView(
  workspace: UmlModelWorkspace,
  viewId: string,
  options: NativeClassRenderOptions = {},
): Promise<NativeClassRenderResult> {
  const umlDi = options.umlDi === undefined ? undefined : parseNativeStructuralUmlDiOptions(options.umlDi);
  const projection = projectNativeClassView(workspace, viewId, options);
  const image = await render(projection.diagram, { renderer: options.renderer });
  return {
    projection,
    image,
    ...(umlDi ? { umlDi: mapNativeStructuralUmlDiView(projection, image.layout as GraphLayout, umlDi) } : {}),
  };
}
