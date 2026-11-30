import { createMemorySourceCatalog, parseText } from '@inkstick/core';

const catalog = createMemorySourceCatalog({
  standardLibraries: {
    dispatch: {
      version: '1.0',
      modules: {
        'review/start.puml': '!include manifest.iuml',
        'review/manifest.iuml': 'class "Parcel manifest" as Manifest',
      },
    },
  },
});
const model = parseText('!include <dispatch/review/start>\nclass Dispatch\nDispatch --> Manifest', { include: catalog.include });
process.stdout.write(JSON.stringify(model, null, 2) + '\n');
