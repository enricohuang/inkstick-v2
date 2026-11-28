# Whole-sheet borders

Use `pageStyle.border` to outline the full diagram sheet. The outline
keeps the existing sheet size and the positions of the drawing and its
document captions. It can use a color, a two-stop stroke gradient, a
line style, or a custom array of dash and gap lengths. A missing width
defaults to one logical pixel. A missing color defaults to black.

```js
import { diagram } from '@inkstick/core';

const drawing = diagram('class', { title: 'Review sheet', seed: 19 })
  .class('Permit')
  .pageBorder({ color: '#4a3c60', width: 4, roughness: 0.8 })
  .build();
```

An explicit `page-border` style rule can apply the stroke to all diagrams
or to a named diagram family. The inline border wins for each field it
supplies. Use width zero, a fully transparent paint, or a thickness too
large for the sheet to suppress the outline. Set `strokeGradient: null`
to restore the scalar color after a gradient rule. Physical page tiles
crop the whole-sheet outline. Their optional splitter borders are a
separate setting. [Export sizing guide](export-sizing.md)

Build and render the [gradient example](../examples/page-border.json).

```sh
npm run build
npm run examples -- page-border
```
