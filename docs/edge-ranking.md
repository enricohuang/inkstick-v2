# Relationship rank controls

Set `rankConstraint: false` on a canonical relationship to keep its
route and meaning while the other relationships rank its vertices.
Omit the field or set it to `true` for normal ranking. A relationship
with `style.hidden: true` can still act as a placement guide.

```js
import { diagram, renderSvg } from '@inkstick/core';

const review = diagram('class', { direction: 'right' })
  .class('Receive').class('Review').class('Archive')
  .connect('Receive', 'Review', 'directed-association', { style: { hidden: true } })
  .connect('Review', 'Archive', 'directed-association', { style: { hidden: true } })
  .connect('Archive', 'Receive', 'directed-association', {
    rankConstraint: false,
    label: 'request revision',
  });

await renderSvg(review);
```

The renderer routes ordinary unranked connections after receiving
the measured vertex positions. Their labels can enlarge the drawing.
State Region and swimlane rank passes use the same filter.

Run `npm run examples -- canonical-graph-rank-constraints` for the
[review return arrow](../examples/canonical-graph-rank-constraints.json).
[PlantUML Layout Engines and Options](https://plantuml.com/layout-engines) ·
[Graphviz edge constraint](https://graphviz.org/docs/attrs/constraint/)

## Attach a note or AssociationClass

An unranked relationship can carry a note or an AssociationClass.
The renderer places their leaders at the measured relationship after
ranking. A ranked relationship can carry attachments on the same sheet.

Run `npm run examples -- unranked-relationship-attachments` for
[the review record and return note](../examples/unranked-relationship-attachments.json).
[OMG UML 2.5.1 §§7.8.2.5 and 11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

## Write an unranked compact arrow

Put `norank` in the arrow's bracket options, for example
`Archive -[#darkgreen,dashed,norank]-> Receive : request revision`.
The same option works on compact Class, Object, Component, Deployment,
Use Case, Package, and State connections. It can appear with visible
ink or with `hidden`. Keep the `norank` token adjacent to its comma or
bracket. Repeating the option keeps one canonical flag.

Run `npm run examples -- source-graph-rank-constraints` for the
[compact review return arrow](../examples/source-graph-rank-constraints.ink).
[PlantUML Layout Engines and Options, norank and hidden](https://plantuml.com/layout-engines)
