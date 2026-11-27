import { z } from 'zod';
import type { GraphLayout } from '../render/graph.js';
import { assertPassiveDiagramData } from './diagram-resources.js';
import { uml251DiagramCatalogProfile } from './diagram-catalog.js';
import { immutableData } from './immutable.js';
import type { NativeClassViewProjection } from './project-class.js';
import { SemanticDataError, semanticResourceUriSchema } from './resources.js';
import { structuralUmlDiView, type StructuralUmlDiView } from './structural-umldi-view.js';
import { NativeValidationBudget, type NativeValidationWork } from './validation-work.js';

export const nativeStructuralUmlDiOptionsSchema = z.strictObject({
  resource: semanticResourceUriSchema,
  diagramId: z.string().min(1).optional(),
  maxSteps: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER).optional(),
});
export type NativeStructuralUmlDiOptions = z.infer<typeof nativeStructuralUmlDiOptionsSchema>;
export interface NativeStructuralUmlDiView extends StructuralUmlDiView {
  readonly work: NativeValidationWork;
}
const capabilities = immutableData({
  version: 1,
  profile: uml251DiagramCatalogProfile,
  option: 'umlDi',
  cliOption: '--umldi',
  tool: 'inkstick_semantic_render',
  artifacts: ['diagram.json', 'diagram-bindings.json'],
  mapped: ['Class and DataType-family shapes', 'Interface', 'Package and Model containers',
    'directed relationships', 'binary Associations', 'ordinary n-ary Associations', 'binary AssociationClasses', 'qualifier boxes and end ownership dots'],
  mappingWork: {
    defaultMaxSteps: 100000,
    scope: 'one measured view;all fragments and assembly',
  },
  projectionAndRenderingBudgets: 'separate existing limits',
  nativeModelUnchanged: true,
  geometry: 'backend-measured finite bounds and ordered waypoints',
  sourceLimitations: 'Known source-rule failures remain explicit in sourceFacets.',
  behavioralUmlDi: false,
  customGlyphAndStyleInterchange: false,
  pixelEquivalentRerender: false,
  fullModelValidation: false,
  fullDiagramInterchangeConformance: false,
});
export function getNativeStructuralUmlDiCapabilities() {
  return capabilities;
}
export function parseNativeStructuralUmlDiOptions(
  input: unknown,
): NativeStructuralUmlDiOptions {
  assertPassiveDiagramData(input);
  const parsed = nativeStructuralUmlDiOptionsSchema.safeParse(input);
  if (!parsed.success)
    throw new SemanticDataError(
      parsed.error.issues.map((e) => ({
        severity: 'error' as const,
        category: 'malformed-transport' as const,
        code: 'structural-umldi-options',
        path: '/options/umlDi/' + e.path.map(String).join('/'),
        message: e.message,
        hint: 'Supply an absolute resource,optional diagramId and positive safe-integer maxSteps;geometry comes from the selected renderer.',
      })),
    );
  return immutableData(parsed.data);
}
/** Called only with the same public render result's projection and measured layout. */
export function mapNativeStructuralUmlDiView(
  projection: NativeClassViewProjection,
  layout: GraphLayout,
  options: NativeStructuralUmlDiOptions,
): NativeStructuralUmlDiView {
  const budget = new NativeValidationBudget(options.maxSteps ?? 100000);
  const mapped = structuralUmlDiView(projection, layout, {
    resource: options.resource,
    diagramId: options.diagramId,
    consumeWork: budget.consumer('projection'),
  });
  return immutableData({ ...mapped, work: budget.snapshot() });
}
