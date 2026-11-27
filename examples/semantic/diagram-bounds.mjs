import { pathToFileURL } from 'node:url';
import {
  diagramDataValue, diagramElementRecord, diagramPropertyKey, getUmlDiagramInterchangeCatalog,
  parseUmlDiagramJson, serializeUmlDiagramJson, uml251DiagramCatalogProfile,
} from '@inkstick/core';

export function boundedLibraryDiagram() {
  const uri = 'urn:example:library-diagram';
  const model = {
    format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [{ uri, elements: [
      { id: 'Library', metaclass: 'Package', properties: { packagedElement: [{ ref: 'Book' }] } },
      { id: 'Book', metaclass: 'Class', properties: { name: ['Book'] } },
    ] }],
  };
  const bounds = diagramDataValue('Bounds', {
    x: [{ real: '20' }], y: [{ real: '30' }], width: [{ real: '140' }], height: [{ real: '64' }],
  });
  const catalog = getUmlDiagramInterchangeCatalog();
  const owns = diagramPropertyKey(catalog.propertyById('UMLDiagramElement-ownedElement').identity);
  const diagram = diagramElementRecord('LibraryClassView', 'UMLClassDiagram', {
    [owns]: [{ ref: 'BookShape' }],
  });
  const shape = diagramElementRecord('BookShape', 'UMLShape', {
    modelElement: [{ ref: 'Book' }], bounds: [bounds],
  });
  return parseUmlDiagramJson({
    format: 'inkstick.uml-diagrams', version: 1, profile: uml251DiagramCatalogProfile,
    model, resources: [{ uri, elements: [diagram, shape] }],
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const diagram = boundedLibraryDiagram();
  if (process.argv.includes('--json')) {
    process.stdout.write(serializeUmlDiagramJson(diagram));
  } else {
    const catalog = getUmlDiagramInterchangeCatalog();
    const shape = diagram.resources[0].elements.find(element => element.id === 'BookShape');
    const key = diagramPropertyKey(catalog.property(shape.metaclass, 'bounds').identity);
    console.log(`${shape.id} stores its bounds at ${key} as ${shape.properties[key][0].datatype.ref}.`);
  }
}
