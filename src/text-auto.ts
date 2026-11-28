import { forgetAuthoringDocument } from './authoring-context.js';
import { compileDocumentSet, isDocumentSetInput, validateCompiledPacket, type DocumentSetValidation } from './document-sets.js';
import type { Diagram } from './model.js';
import type { PreprocessOptions } from './preprocess/types.js';

interface AutomaticText extends DocumentSetValidation {
  collection: boolean;
  diagram?: Diagram;
}

/** A module can produce pages even when the raw text has no page directive.
 * Compile once before choosing the command's model shape or image options. */
export function validateAutomaticText(source: string, options: PreprocessOptions, forceCollection = false): AutomaticText {
  const compiled = compileDocumentSet(source, options);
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
