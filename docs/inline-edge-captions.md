# Inline relationship captions

In compact State source, `skinparam stateDiagramEdgeLabelStyle node`
applies to the entire sheet. It can appear after the transitions. Use
`none` for adjacent captions or write `-[node]->` to select an inline
caption on one arrow. This option can share the brackets with shaft paint
and `norank`. A transition without text draws an ordinary connector.

```plantuml
@startuml
state Ready
state Inspecting
Ready -[dashed,node]-> Inspecting : submit [signed] / open record
@enduml
```

Place `EdgeLabelStyle node` inside a multiline `skinparam stateDiagram`
block for the grouped spelling. Run `npm run examples -- source-inline-state-captions`
to render the [compact filing workflow](../examples/source-inline-state-captions.ink).

Inline State captions use legacy `ArrowFontColor`, `ArrowFontName`,
`ArrowFontSize` and `ArrowFontStyle`, including the `stateArrow` aliases
and the multiline `skinparam arrow` form. An arrow font property takes
precedence over its `DefaultFont` counterpart on an inline caption.
Run `npm run examples -- source-inline-caption-fonts` to see the
[inline and adjacent typography](../examples/source-inline-caption-fonts.ink).

Compact CSS root and arrow fonts apply to adjacent captions. Use the
legacy skin parameters above to style inline captions in compact source.
Run `npm run examples -- source-state-caption-css` to render a
[sheet with all three font scopes](../examples/source-state-caption-css.ink).

## Canonical JSON and builders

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

An edge style selector can include `labelPlacement: "node"` or
`labelPlacement: "adjacent"`. Omitted placement matches the adjacent
selector. `StyleSelectorSchema` accepts the placement field and
`StyleRuleSchema` checks that its target is `edge`. Explicit `style.text`
on an edge takes precedence over its rules.
Run `npm run examples -- styled-inline-edge-captions` for
[different lettering on the two placements](../examples/styled-inline-edge-captions.json).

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
