import { pathToFileURL } from 'node:url';
import { NativeTemplateIndex } from '@inkstick/core';

export const catalogueUri = 'urn:example:catalogue-templates';
export const catalogueRef = ref => ({ resource: catalogueUri, ref });
export const refs = (...names) => names.map(ref => ({ ref }));
export const record = (id, metaclass, properties = {}) => ({ id, metaclass, properties });

export function catalogueTemplateModel() {
  return {
    format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [{
      uri: catalogueUri,
      elements: [
        record('Library', 'Package', { packagedElement: refs('Catalogue', 'Book', 'BookCatalogue') }),
        record('Catalogue', 'Class', {
          name: ['Catalogue'], ownedTemplateSignature: refs('Signature'), ownedAttribute: refs('entry', 'related'),
          ownedOperation: refs('lookup'),
        }),
        record('Signature', 'RedefinableTemplateSignature', { ownedParameter: refs('EntryFormal') }),
        record('EntryFormal', 'ClassifierTemplateParameter', {
          ownedParameteredElement: refs('Entry'), allowSubstitutable: [false],
        }),
        record('Entry', 'Class', { name: ['Entry'] }),
        record('Book', 'Class', { name: ['Book'] }),
        record('BookCatalogue', 'Class', {
          name: ['Book catalogue'], templateBinding: refs('BookBinding'),
        }),
        record('BookBinding', 'TemplateBinding', {
          signature: refs('Signature'), parameterSubstitution: refs('SelectBook'),
        }),
        record('SelectBook', 'TemplateParameterSubstitution', { formal: refs('EntryFormal'), actual: refs('Book') }),
        record('entry', 'Property', { name: ['entry'], type: refs('Entry') }),
        record('related', 'Property', { name: ['related catalogue'], type: refs('Catalogue') }),
        record('lookup', 'Operation', { name: ['lookup'], ownedParameter: refs('result') }),
        record('result', 'Parameter', { direction: ['return'], type: refs('Entry') }),
      ],
    }],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const transfer = new NativeTemplateIndex(catalogueTemplateModel()).transfer(catalogueRef('BookBinding'));
  if (process.argv.includes('--json')) {
    process.stdout.write(JSON.stringify(transfer, null, 2) + '\n');
  } else {
    const entry = transfer.copies.find(item => item.source.ref === 'entry');
    const copy = transfer.resource.elements.find(element => element.id === entry.copy.ref);
    console.log('The transferred entry has type ' + copy.properties.type[0].ref + '.');
  }
}
