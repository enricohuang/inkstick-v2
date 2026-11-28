import { parseText } from '@inkstick/core';

const stored = 'class $reviewer\nDesk -- $reviewer';
const body = stored.split('\n').map((raw, index) => ({
  raw, location: { file: 'review-fragment.ink', line: index + 1, column: 1 },
}));
const definitions = [{ id: 'ROUTE', body, sources: { 'review-fragment.ink': stored } }];
const diagram = parseText('!$reviewer="Reviewer"\nclass Desk\n!includedef ROUTE', { definitions });
console.log(JSON.stringify(diagram, null, 2));
