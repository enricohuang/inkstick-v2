import { forgetAuthoringDocument } from './authoring-context.js';
import { compileDocumentSet, compileDocumentSetAsync, isDocumentSetInput, validateCompiledPacket,
  type DocumentSetCompilation, type DocumentSetValidation } from './document-sets.js';
import type { TextDiagramInput } from './text-source.js';
import type { Diagram } from './model.js';
import type { PreprocessOptions } from './preprocess/types.js';
import type { AsyncAuthoringOptions } from './image-resources.js';

interface AutomaticText extends DocumentSetValidation {
  collection: boolean;
  diagram?: Diagram;
}

/** A module can produce pages even when the raw text has no page directive.
 * Compile once before choosing the command's model shape or image options. */
export function validateAutomaticText(source: string, options: PreprocessOptions, forceCollection = false): AutomaticText {
  return finishAutomaticText(source, compileDocumentSet(source, options), forceCollection);
}

export async function validateAutomaticTextAsync(
  source: string, options: AsyncAuthoringOptions, forceCollection = false,
  mapDiagram?: (diagram: TextDiagramInput) => TextDiagramInput,
): Promise<AutomaticText> {
  const compiled = await compileDocumentSetAsync(source, options);
  if (compiled.ok && mapDiagram) {
    for (const entry of compiled.input.documents) entry.diagram = mapDiagram(entry.diagram);
  }
  return finishAutomaticText(source, compiled, forceCollection);
}

function finishAutomaticText(source: string, compiled: DocumentSetCompilation, forceCollection: boolean): AutomaticText {
  const independent = compiled.ok ? compiled.input.documents.length > 1 :
    Object.keys(compiled.sourceMap).some(path => path.startsWith('documents.1.'));
  const collection = forceCollection || independent || isDocumentSetInput(source);
  const validated = validateCompiledPacket(source, compiled);
  if (collection) return { ...validated, collection };

  const diagram = validated.documentSet?.documents[0]?.diagram;
  if (diagram) forgetAuthoringDocument(diagram);
  const prefix = 'documents.0.diagram';
  const diagnostics = validated.diagnostics.map(diagnostic => {
    const { path } = diagnostic;
    return { ...diagnostic, path: path === prefix ? '$' : path.startsWith(prefix + '.') ? path.slice(prefix.length + 1) : path };
  });
  return { ...validated, diagram, diagnostics, collection };
}
