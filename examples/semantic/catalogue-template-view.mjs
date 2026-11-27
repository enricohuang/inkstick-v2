import { pathToFileURL } from 'node:url';
import {
  nativePrimitiveTypesLibrary, projectNativeClassView, renderNativeClassView, serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { catalogueRef, catalogueTemplateModel, record, refs } from './catalogue-template-transfer.mjs';

export function catalogueTemplateWorkspace() {
  const model = catalogueTemplateModel();
  const primitives = nativePrimitiveTypesLibrary('2.5.1');
  const elements = model.resources[0].elements;
  elements.find(item => item.id === 'Signature').properties.ownedParameter.push(...refs('PageSizeFormal'));
  elements.push(
    record('PageSizeFormal', 'TemplateParameter', {
      ownedParameteredElement: refs('pageSize'), ownedDefault: refs('defaultPageSize'),
    }),
    record('pageSize', 'LiteralInteger', { name: ['pageSize'], type: [primitives.types.Integer] }),
    record('defaultPageSize', 'LiteralInteger', { type: [primitives.types.Integer], value: [{ integer: '25' }] }),
  );
  model.resources.push(primitives.resource);
  return {
    format: 'inkstick.uml-workspace', version: 1, model,
    views: [{
      id: 'catalogue-templates', kind: 'class', title: 'Catalogue templates',
      occurrences: [
        { id: 'generic', element: catalogueRef('Catalogue') },
        { id: 'books', element: catalogueRef('BookCatalogue') },
      ],
    }],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = catalogueTemplateWorkspace();
  const options = { showTemplates: true, showOperations: true };
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'catalogue-templates', {
      ...options, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(image.svg);
  } else {
    const projected = projectNativeClassView(workspace, 'catalogue-templates', options);
    for (const node of projected.diagram.nodes) console.log(node.label, node.templateParameters ?? []);
  }
}
