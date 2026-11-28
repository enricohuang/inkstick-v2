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

Compact sources can set `skinparam diagramBorderColor COLOR` and
`skinparam diagramBorderThickness WIDTH`. A `skinparam diagram` block
accepts `BorderColor` and `BorderThickness` on separate lines. Each field
uses its last global declaration. The renderer accepts named and hex
colors and the four two-stop gradient spellings. Unknown colors use a
white fallback with a warning. Conditional stroke colors report an
error when they are the final color declaration.
[PlantUML skin parameters](https://plantuml.com/skinparam)
[PlantUML gradient syntax](https://plantuml.com/color)

Thickness accepts unsigned decimals such as `.5`, `3`, and `3.`.
Unsupported spellings report a warning and use the default width when
a color selects a border. Stereotype qualifiers leave the sheet outline
unchanged. The [compact example](../examples/page-border.ink) combines
a nested color with a later global thickness.

```sh
npm run examples -- page-border-source
```

A structural `newpage` carries the latest color and width into the next
sheet in the same source envelope. A new envelope starts with its own
settings. Logical Sequence pages each draw the outline. Try the
[two-sheet Class source](../examples/page-border-sheets.ink).

```sh
node dist/cli.js render examples/page-border-sheets.ink --format svg --output-dir output/review-sheets
```
