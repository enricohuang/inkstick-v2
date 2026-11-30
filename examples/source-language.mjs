import { sourceKeywords, sourceLanguage, textDiagramTypes } from '@inkstick/core';

const legend = {
  families: textDiagramTypes,
  includeCommands: sourceKeywords.filter(word => word.startsWith('!include')),
  typographyProperties: sourceLanguage.cssProperties.filter(name => name.startsWith('Font')),
};
process.stdout.write(JSON.stringify(legend, null, 2) + '\n');
