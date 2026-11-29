import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { DiagramThemeSchema, DirectionSchema } from '../model.js';
import { rendererNames } from '../render/backend.js';
import { nativeAssociationViewOptionsSchema } from './association-captions.js';
import { nativeInterfaceViewOptionsSchema } from './interface-views.js';
import { nativeMemberViewOptionsSchema } from './member-views.js';
import { nativeTemplateViewOptionsSchema } from './template-views.js';
import { nativeMemberValueOptionsSchema } from './member-values.js';
import { nativeOperationViewOptionsSchema } from './operation-captions.js';
import { parseNativeProfileDisplay } from './profile-captions.js';
import { SemanticDataError } from './resources.js';
import { nativeStructuralTypeOptionsSchema } from './structural-types.js';
import { nativeStructuralUmlDiOptionsSchema } from './structural-umldi.js';
import { NativeValidationWorkLimitError } from './validation-work.js';
import { nativeInteractionIdentitySchema } from './native-interaction-context.js';
import { nativeStateIdentitySchema } from './state-workspace.js';
import { activityIdentitySchema } from './project-activity.js';
import { prepareNativeSemanticViewArtifacts } from './native-view-artifacts.js';

export function registerNativeViewRenderTool(
  server: McpServer,
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean },
): void {
  server.registerTool('inkstick_semantic_render', {
    description: 'Render a native Class, Activity, StateMachine, Sequence or Timing workspace view and return a hashed SVG or PNG bundle with workspace and projection. Select umlDi for measured diagram records and their native bindings.',
    annotations,
    inputSchema: z.strictObject({
      workspace: z.unknown(),
      view: z.string().min(1),
      activity: activityIdentitySchema.optional(),
      stateMachine: nativeStateIdentitySchema.optional(),
      interaction: nativeInteractionIdentitySchema.optional(),
      maxInteractionSteps: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
      regionLayout: z.enum(['stacked', 'side-by-side']).optional(),
      maxStateSteps: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
      maxActivitySteps: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
      format: z.enum(['svg', 'png']).optional(),
      renderer: z.enum(rendererNames).optional(),
      direction: DirectionSchema.optional(),
      seed: z.number().int().min(1).max(2147483647).optional(),
      theme: DiagramThemeSchema.optional(),
      showAttributes: z.boolean().optional(),
      profileDisplay: z.unknown().optional(),
      umlDi: nativeStructuralUmlDiOptionsSchema.optional(),
      sourceName: z.string().optional(),
      maxReferenceFacts: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
      ...nativeOperationViewOptionsSchema.shape,
      ...nativeInterfaceViewOptionsSchema.shape,
      ...nativeStructuralTypeOptionsSchema.shape,
      ...nativeAssociationViewOptionsSchema.shape,
      ...nativeMemberViewOptionsSchema.shape,
      ...nativeTemplateViewOptionsSchema.shape,
      ...nativeMemberValueOptionsSchema.shape,
    }),
  }, async ({ workspace, view, profileDisplay, ...options }) => {
    try {
      const bundle = await prepareNativeSemanticViewArtifacts(workspace, view, {
        ...options,
        ...(profileDisplay === undefined ? {} : { profileDisplay: parseNativeProfileDisplay(profileDisplay) }),
      });
      const manifest = bundle.files.find(file => file.fileName === 'manifest.json')!;
      const artifacts = bundle.files.map(({ fileName, mimeType, sha256, bytes }) => ({
        fileName, mimeType, sha256, bytes, uri: 'inkstick://native/' + manifest.sha256 + '/' + fileName,
      }));
      const data = {
        status: 'partial', nativeConformance: 'unverified', fullModelValidation: false,
        manifest: bundle.manifest, artifacts,
      };
      return {
        structuredContent: data,
        content: [
          { type: 'text' as const, text: JSON.stringify(data) },
          ...bundle.files.map((file, index) => file.mimeType === 'image/png'
            ? { type: 'image' as const, data: file.content, mimeType: 'image/png' }
            : {
              type: 'resource' as const,
              resource: { uri: artifacts[index]!.uri, mimeType: file.mimeType, text: file.content },
            }),
        ],
      };
    } catch (error) {
      const diagnostics = error instanceof SemanticDataError ? error.diagnostics
        : error instanceof NativeValidationWorkLimitError ? [error.diagnostic]
        : [{
          severity: 'error', category: 'unsupported-capability', code: 'native-render-unavailable',
          path: '', message: error instanceof Error ? error.message : String(error),
          hint: 'Supply a supported native workspace view and rendering options.',
        }];
      const data = {
        status: diagnostics.every(item => item.category === 'inconclusive') ? 'inconclusive' : 'rejected',
        nativeConformance: 'unverified', fullModelValidation: false, diagnostics,
      };
      return {
        isError: true,
        structuredContent: data,
        content: [{ type: 'text' as const, text: JSON.stringify(data) }],
      };
    }
  });
}
