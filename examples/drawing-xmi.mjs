import { pathToFileURL } from 'node:url';
import { diagram, exportXmi } from '@inkstick/core';

export function catalogueDrawing() {
  return diagram('class', { title: 'Public catalogue' })
    .package('Collections')
    .within('Collections', builder => builder
      .class('Catalogue')
      .class('Book', 'Book & edition', {
        attributes: [{ name: 'isbn', type: 'String', visibility: 'public' }],
        operations: [{ name: 'lookup', parameters: ['code: String'], type: 'Book' }],
      })
      .interface('Search'))
    .compose('Catalogue', 'Book', { id: 'contains', sourceRole: 'catalogue', sourceMultiplicity: '1', targetRole: 'books', targetMultiplicity: '0..*' })
    .realize('Catalogue', 'Search', { id: 'search' });
}

export function borrowingDrawing() {
  return diagram('object', { title: 'Current loans' })
    .object('card', 'Loan card', { attributes: ['state = ready'], body: ['read()'] })
    .object('book', 'Book copy')
    .link('card', 'book', { label: 'records' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const builder = process.argv.includes('--object') ? borrowingDrawing() : catalogueDrawing();
  const dialect = process.argv.find(arg => ['standard', 'star', 'argo', 'script'].includes(arg)) ?? 'argo';
  process.stdout.write(exportXmi(builder, { dialect }).xml);
}
