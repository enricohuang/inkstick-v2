import { pathToFileURL } from 'node:url';
import { NativeClassifierIndex, NativeTemplateIndex } from '@inkstick/core';
import { catalogueRef, catalogueTemplateModel, record, refs } from './catalogue-template-transfer.mjs';

export function catalogueCompositionModel() {
  const model = catalogueTemplateModel();
  const elements = model.resources[0].elements;
  const find = id => elements.find(element => element.id === id);
  find('Library').properties.packagedElement.push(...refs('Periodical'));
  find('BookCatalogue').properties.templateBinding.push(...refs('PeriodicalBinding'));
  find('BookCatalogue').properties.ownedAttribute = refs('sectionName');
  elements.push(
    record('Periodical', 'Class', { name: ['Periodical'] }),
    record('PeriodicalBinding', 'TemplateBinding', { signature: refs('Signature'), parameterSubstitution: refs('SelectPeriodical') }),
    record('SelectPeriodical', 'TemplateParameterSubstitution', { formal: refs('EntryFormal'), actual: refs('Periodical') }),
    record('sectionName', 'Property', { name: ['section name'] }),
  );
  return model;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const templates = new NativeTemplateIndex(catalogueCompositionModel());
  const composition = templates.classifierComposition(catalogueRef('BookCatalogue'));
  const effective = new NativeClassifierIndex(composition.evaluationModel);
  console.log(composition.intermediates.length + ' template bindings, ' +
    effective.allFeatures(composition.root).length + ' effective Features.');
}
