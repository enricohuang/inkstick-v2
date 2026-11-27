import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView, serializeUmlWorkspaceJson } from '@inkstick/core';
import { libraryQualifiedLoansWorkspace } from './library-qualified-loans.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const element = (id, metaclass, properties) => ({ id, metaclass, properties });

export function libraryEndModifiersWorkspace() {
  const workspace = libraryQualifiedLoansWorkspace();
  const elements = workspace.model.resources[0].elements;
  elements.find(item => item.id === 'Library').properties.packagedElement.push(...refs('Reader'));
  elements.find(item => item.id === 'Member').properties.generalization = refs('readerGeneral');
  const bookEnd = elements.find(item => item.id === 'bookEnd');
  Object.assign(bookEnd.properties, {
    isDerived: [true], isDerivedUnion: [true], isReadOnly: [true],
    subsettedProperty: refs('activeReading'), redefinedProperty: refs('activeReading'),
  });
  elements.push(
    element('Reader', 'Class', { name: ['Reader'], ownedAttribute: refs('activeReading') }),
    element('readerGeneral', 'Generalization', { general: refs('Reader') }),
    element('activeReading', 'Property', {
      name: ['current reading'], type: refs('Book'), lowerValue: refs('zeroReadings'), upperValue: refs('manyReadings'),
    }),
    element('zeroReadings', 'LiteralInteger', { value: [{ integer: '0' }] }),
    element('manyReadings', 'LiteralUnlimitedNatural', { value: [{ unlimited: '*' }] }),
  );
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryEndModifiersWorkspace();
  const options = { showAssociations: true, showAssociationQualifiers: true, showAssociationEndModifiers: true };
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'loan-details', options);
    process.stdout.write(image.svg);
  } else {
    const view = projectNativeClassView(workspace, 'loan-details', options);
    console.log(view.associations[0].ends[0].label.primary);
  }
}
