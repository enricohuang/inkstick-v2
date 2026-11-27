import { pathToFileURL } from 'node:url';
import {
  diagramDataValue, diagramElementRecord, inspectUmlDiagramDocument, parseUmlDiagramJson,
} from '@inkstick/core';
import { boundedLibraryDiagram } from './diagram-bounds.mjs';

const umlDi = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi';
const role = id => umlDi + '#' + id;
const refs = (...ids) => ids.map(ref => ({ ref }));

export function libraryTopology() {
  const document = structuredClone(boundedLibraryDiagram());
  const [view] = document.resources[0].elements;
  const model = document.model.resources[0];
  model.elements[0].properties.packagedElement.push({ ref: 'Loan' });
  model.elements.push({ id: 'Loan', metaclass: 'Class', properties: { name: ['Loan'] } });
  view.properties[role('UMLDiagram-isFrame')] = [false];
  view.properties[role('UMLDiagramElement-ownedElement')] = refs('BookShape', 'LoanShape', 'Links');
  view.properties[role('UMLDiagramElement-localStyle')] = refs('ViewStyle');

  const point = diagramDataValue('Point', { x: [{ real: '160' }], y: [{ real: '62' }] });
  document.resources[0].elements.push(
    diagramElementRecord('LoanShape', 'UMLShape', { modelElement: refs('Loan') }),
    diagramElementRecord('Links', 'UMLEdge', {
      [role('UMLEdge-source')]: refs('BookShape'),
      [role('UMLEdge-target')]: refs('LoanShape'),
      waypoint: [point, point],
    }),
    diagramElementRecord('ViewStyle', 'UMLStyle', { fontName: ['Book Serif'], fontSize: [{ real: '12' }] }),
  );
  return parseUmlDiagramJson(document);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const inspection = inspectUmlDiagramDocument(libraryTopology(), { checkRules: true });
  if (inspection.status !== 'partial') throw new Error(JSON.stringify(inspection.diagnostics));
  for (const occurrence of inspection.views[0].occurrences) {
    const names = occurrence.models.map(({ element }) => element.ref).join(', ');
    console.log(names ? `${occurrence.element.ref} depicts ${names}` : occurrence.element.ref);
  }
}
