import { diagram, renderSvg } from '@inkstick/core';

const model = diagram('class', { textFormat: 'creole', title: '**Parcel manifest**' })
  .class('manifest', '<color:navy>Manifest</color>', { body: ['""reference"" · <U+221E>'] })
  .class('carrier', '[[https://example.org/dispatch{Dispatch guide} Carrier]]')
  .depend('manifest', 'carrier', { label: '__hands off__' });
process.stdout.write(await renderSvg(model));
