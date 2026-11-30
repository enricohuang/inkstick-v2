# Inline relationship captions

Set `labelPlacement: "node"` to place a measured caption on the
relationship. The connector runs up to each side of the caption
and keeps its ordinary heads. The default caption surface is
transparent. Supply `labelFrameStyle` for an explicit background,
outline, or seeded fill. Use `style.text` to style the lettering.

```js
import { diagram, renderSvg } from '@inkstick/core';

const review = diagram('state')
  .state('Waiting')
  .state('Reviewing')
  .connect('Waiting', 'Reviewing', 'transition', {
    trigger: 'submit',
    guard: 'ready',
    effect: 'record',
    labelPlacement: 'node',
    labelFrameStyle: { background: 'lemonchiffon', color: 'saddlebrown' },
  });

await renderSvg(review);
```

The compact label is a drawing choice for existing relationship
text. State triggers, guards and effects remain in their canonical
fields. Omit `labelPlacement` or use `"adjacent"` to put the text beside
its relationship.

Run `npm run examples -- canonical-inline-edge-captions` for the
[review transition example](../examples/canonical-inline-edge-captions.json).

If a caption cannot fit between existing bends, layout can give it a
run outside the crowded area. Comment and AssociationClass leaders keep
their contacts with the original relationship. Thick and parallel shafts
break around the caption frame using the painted widths. Run
`npm run examples -- crowded-inline-edge-captions` for an
[Association with both leaders and parallel shafts](../examples/crowded-inline-edge-captions.json).

[PlantUML State, Edge Label Style](https://plantuml.com/state-diagram) ·
[ELK inline edge labels](https://eclipse.dev/elk/reference/options/org-eclipse-elk-edgeLabels-inline.html) ·
[OMG UML 2.5.1 §14.2.4.8](https://www.omg.org/spec/UML/2.5.1/PDF)
