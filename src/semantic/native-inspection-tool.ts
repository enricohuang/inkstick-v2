import { fumlExecutionRequestSchema, type FumlExecutionRequest } from '../execution/fuml-execution-request.js';
import { fumlLiteralRequestSchema, type FumlLiteralRequest } from '../execution/fuml-literals.js';
import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { inspectNativeDocument } from './inspect.js';
import { nativeNodeQueryNames } from './node-query-requests.js';
import { editNativeProfiles, type NativeProfileEditResult } from './profile-edits.js';
import { readSemanticJson, semanticReferenceSchema, SemanticDataError } from './resources.js';
import { nativeStaticValidationTool } from './static-validation-tool.js';
import { nativeValueQueryNames } from './value-specifications.js';

const budget = z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional();
const valueQuery = z.strictObject({ value: semanticReferenceSchema, query: z.enum(nativeValueQueryNames) });
const result = (data: Record<string, unknown>) => ({
  content: [{ type: 'text' as const, text: JSON.stringify(data) }], structuredContent: data,
});

export function registerNativeInspectionTool(
  server: McpServer,
  annotations: { readOnlyHint: boolean; destructiveHint: boolean; idempotentHint: boolean; openWorldHint: boolean },
): void {
  server.registerTool('inkstick_semantic_inspect', {
    description: 'Inspect passive native UML model, workspace or diagram JSON. Select fUML value evaluations and Activity invocations, literal and node queries, redefinition and structured Activity checks, Template transfers, effective Classifier composition and copied or normalized PackageMerge results. Select staticValidation for one bounded selected-facet report and its canonical artifacts. Optional profileEdits returns an atomic edited model.',
    annotations,
    inputSchema: z.strictObject({
      model: z.unknown(),
      staticValidation: z.unknown().optional(),
      sourceName: z.string().optional(),
      maxReferenceFacts: budget,
      maxClassifierSteps: budget,
      maxTemplateTransferSteps: budget,
      maxTemplateBindings: budget,
      templateTransfers: z.array(semanticReferenceSchema).optional(),
      classifierCompositions: z.array(semanticReferenceSchema).optional(),
      packageMergeTraits: z.array(z.strictObject({
        receiving: semanticReferenceSchema, merged: semanticReferenceSchema,
      })).optional(),
      packageMergeExpansions: z.array(z.union([
        semanticReferenceSchema,
        z.strictObject({
          receiving: semanticReferenceSchema,
          mode: z.enum(['copy', 'normalize']).optional(),
          typeChoices: z.array(z.strictObject({
            element: semanticReferenceSchema, type: semanticReferenceSchema,
          })).optional(),
        }),
      ])).optional(),
      valueQueries: z.array(valueQuery).optional(),
      redefinitionChecks: z.boolean().optional(),
      activityChecks: z.boolean().optional(),
      controlNodeChecks: z.boolean().optional(),
      fumlEvaluations: fumlLiteralRequestSchema.optional(),
      fumlExecution: fumlExecutionRequestSchema.optional(),
      pinChecks: z.boolean().optional(),
      loopChecks: z.boolean().optional(),
      conditionalChecks: z.boolean().optional(),
      nodeQueries: z.array(z.strictObject({
        node: semanticReferenceSchema,
        query: z.string().min(1).describe('Node queries: ' + nativeNodeQueryNames.join(', ')),
      })).optional(),
      diagramRules: z.boolean().optional(),
      profileEdits: z.unknown().optional(),
      completeApplications: z.boolean().optional(),
    }),
  }, async ({ model, staticValidation, profileEdits, completeApplications, fumlEvaluations, fumlExecution, ...options }) => {
    if (staticValidation !== undefined) return nativeStaticValidationTool(model, staticValidation, [
      profileEdits, completeApplications, fumlEvaluations, fumlExecution, ...Object.values(options),
    ]);
    let profileEdit: NativeProfileEditResult | undefined;
    try {
      if (completeApplications !== undefined && profileEdits === undefined) {
        throw new SemanticDataError([{
          severity: 'error', category: 'unsupported-capability', code: 'profile-completion-option-scope',
          path: '/options/completeApplications',
          message: 'completeApplications requires explicit profileEdits in this inspection tool.',
          hint: 'Supply the atomic profile edit array, including an empty array for completeness-only checking.',
        }]);
      }
      if (profileEdits !== undefined) {
        profileEdit = editNativeProfiles({
          format: 'inkstick.profile-edit', version: 1, model: readSemanticJson(model, options),
          edits: profileEdits, completeApplications,
        }, options);
      }
    } catch (error) {
      if (!(error instanceof SemanticDataError)) throw error;
      return {
        isError: true,
        ...result({
          status: error.diagnostics.every(d => d.category === 'inconclusive') ? 'inconclusive' : 'rejected',
          inputUnchanged: true, fullModelValidation: false, diagnostics: error.diagnostics,
        }),
      };
    }
    return result({
      ...inspectNativeDocument(profileEdit?.model ?? model, {
        ...options,
        fumlEvaluations: fumlEvaluations as FumlLiteralRequest | undefined,
        fumlExecution: fumlExecution as FumlExecutionRequest | undefined,
      }),
      ...(profileEdit ? { profileEdit } : {}),
    });
  });
}
