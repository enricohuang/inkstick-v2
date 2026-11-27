import { z } from 'zod';
import { immutableData } from './immutable.js';
import { assertPassiveQueryData } from './passive-query-data.js';
import {
  readSemanticJson,
  semanticReferenceSchema,
  SemanticDataError,
  type SemanticDiagnostic,
  type UmlModelReference,
} from './resources.js';
import type { UmlModelIdentity } from './ownership.js';
export const nativeNodeQueryNames = immutableData([
  'allActions',
  'allOwnedNodes',
  'sourceNodes',
  'targetNodes',
] as const);
export type NativeNodeQueryName = (typeof nativeNodeQueryNames)[number];
export interface NativeNodeQueryRequest {
  readonly node: UmlModelReference;
  readonly query: string;
}
export interface NativeNodeQueryResult {
  readonly status: 'computed';
  readonly source: UmlModelIdentity;
  readonly query: NativeNodeQueryName;
  readonly nativeOperation: string;
  readonly sourceOwner: string;
  readonly sourcePath: string;
  readonly nodes: readonly UmlModelIdentity[];
  readonly fullModelValidation: false;
}
export const nodeQueryProblem = (
  code: string,
  message: string,
  path = '/options/nodeQueries',
  category: SemanticDiagnostic['category'] = 'malformed-transport',
) =>
  new SemanticDataError([
    {
      severity: 'error',
      category,
      code,
      path,
      message,
      hint:
        'Use at most64passive {node:{resource?,ref},query} records. Supported queries: ' +
        nativeNodeQueryNames.join(', ') +
        '. No partial query array is returned;opaque code remains passive.',
    },
  ]);
export function parseNativeNodeQueryRequests(input: unknown): readonly NativeNodeQueryRequest[] {
  let data: unknown;
  try {
    data = readSemanticJson(input);
  } catch (error) {
    if (!(error instanceof SemanticDataError)) throw error;
    throw new SemanticDataError(
      error.diagnostics.map((d) => ({ ...d, path: '/options/nodeQueries' + d.path })),
    );
  }
  assertPassiveQueryData(data, 'Node-query', (kind, message) =>
    nodeQueryProblem(
      kind === 'budget' ? 'node-query-transport-budget-exhausted' : 'non-passive-node-query',
      message,
      '/options/nodeQueries',
      kind === 'budget' ? 'inconclusive' : 'malformed-transport',
    ),
  );
  if (Array.isArray(data) && data.length > 64)
    throw nodeQueryProblem(
      'node-query-request-limit',
      'At most64explicit node queries are evaluated per request.',
      '/options/nodeQueries',
      'inconclusive',
    );
  const parsed = z
    .array(z.strictObject({ node: semanticReferenceSchema, query: z.string().min(1) }))
    .safeParse(data);
  if (!parsed.success) {
    const issue = parsed.error.issues[0]!,
      path =
        '/options/nodeQueries' +
        issue.path.map((p) => '/' + String(p).replace(/~/g, '~0').replace(/\//g, '~1')).join('');
    throw nodeQueryProblem(
      'invalid-node-query-requests',
      'Supply an array of {node:{resource?,ref},query} records. ' + issue.message,
      path,
    );
  }
  return immutableData(parsed.data);
}
