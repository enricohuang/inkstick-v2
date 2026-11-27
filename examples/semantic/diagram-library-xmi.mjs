import { pathToFileURL } from 'node:url';
import { exportUmlDiagramXmi, importUmlDiagramXmi, umlDiagramXmiProfile } from '@inkstick/core';
import { libraryTopology } from './diagram-library-topology.mjs';

export function libraryInterchange() {
  const document = structuredClone(libraryTopology());
  const modelUri = 'urn:example:library-model';
  document.model.resources[0].uri = modelUri;
  const [diagram, book, loan] = document.resources[0].elements;
  const uml = 'http://www.omg.org/spec/UML/20161101';
  diagram.properties['http://www.omg.org/spec/DD/20131001/DI.xmi#Diagram-name'] = ['Loan view'];
  diagram.properties[uml + '/UML.xmi#NamedElement-name'] = ['Library catalogue'];
  book.properties[uml + '/UMLDI.xmi#UMLDiagramElement-modelElement'] = [{ resource: modelUri, ref: 'Book' }];
  loan.properties[uml + '/UMLDI.xmi#UMLDiagramElement-modelElement'] = [{ resource: modelUri, ref: 'Loan' }];
  return document;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const document = libraryInterchange();
  if (process.argv.includes('--document')) {
    process.stdout.write(JSON.stringify(document, null, 2) + '\n');
  } else {
    const bundle = exportUmlDiagramXmi(document, { profile: umlDiagramXmiProfile });
    if (process.argv.includes('--bundle')) {
      process.stdout.write(JSON.stringify(bundle, null, 2) + '\n');
    } else {
      const restored = importUmlDiagramXmi(bundle);
      console.log(`${restored.document.resources[0].elements.length} diagram records across ${bundle.resources.length} XML documents`);
    }
  }
}
