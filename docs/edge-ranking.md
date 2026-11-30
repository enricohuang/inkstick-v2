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
