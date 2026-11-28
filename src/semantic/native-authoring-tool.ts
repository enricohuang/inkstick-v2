import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { authorNativeUmlRequest } from './native-authoring-request.js';
import { SemanticDataError } from './resources.js';

export function registerNativeAuthoringTool(
  server: McpServer,
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  },
): void {
  server.registerTool(
    'inkstick_semantic_author',
    {
      description:
        'Author a canonical UML 2.5.1 workspace from a passive native authoring request. ' +
        'Build and reconcile typed declarations or compile and reconcile compact Class and Sequence text. ' +
        'Reconciliation takes the previous result and explicit identity or deletion choices. ' +
        'The response includes aliases, source origins, optional Profile and reconciliation metadata, ' +
        'and the inclusive authoring work. Use inkstick_notations to discover supported syntax and limits.',
      inputSchema: z.strictObject({
        request: z
          .unknown()
          .describe(
            'Passive request object or JSON text: {format:"inkstick.native-uml-authoring",version:1,operation:"build"|"reconcile"|"compile-text"|"reconcile-text",specification? or text?,options,existing?}.',
          ),
      }),
      annotations,
    },
    async ({ request }) => {
      try {
        const data = { ...authorNativeUmlRequest(request) };
        return {
          content: [{ type: 'text' as const, text: JSON.stringify(data) }],
          structuredContent: data,
        };
      } catch (error) {
        const diagnostics =
          error instanceof SemanticDataError
            ? error.diagnostics
            : [
                {
                  severity: 'error',
                  category: 'unsupported-capability',
                  code: 'native-authoring-unavailable',
                  path: '',
                  message: error instanceof Error ? error.message : String(error),
                  hint: 'Supply a passive version1 native authoring request with supported declarations and explicit aliases.',
                },
              ];
        const data = {
          status: diagnostics.every((d) => d.category === 'inconclusive')
            ? 'inconclusive'
            : 'rejected',
          fullModelValidation: false,
          diagnostics,
        };
        return {
          isError: true,
          content: [{ type: 'text' as const, text: JSON.stringify(data) }],
          structuredContent: data,
        };
      }
    },
  );
}
