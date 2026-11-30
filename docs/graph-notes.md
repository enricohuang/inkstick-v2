# Graph notes

A note can hold a comment anywhere on a graph sheet. Give it a stable
node ID and a prose label. Set `noteShape` to `folded`, `rectangle`, or
`hexagon`. The folded corner is the default. Labels can use the same
[rich captions](rich-text.md) as other diagram labels.

```js
import { diagram, renderSvg } from '@inkstick/core';

const intake = diagram('class')
  .class('Request', 'Customer request')
  .note('Audit', 'Queue a daily audit.', {
    noteShape: 'rectangle',
    style: { color: '#286247', background: '#e9faf2' },
  });

const svg = await renderSvg(intake);
```

Run `npm run examples -- graph-notes` to render the [JSON example](../examples/graph-notes.json)
in both drawing styles. Use `inkstick render examples/graph-notes.json --format utxt`
to read the captions in a terminal.

UML 2.5.1 §7.2.4 and Figure 7.2 specify the folded-corner Comment symbol.
PlantUML Class documents the rectangular and hexagonal variants under
“More on notes”. [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF),
[PlantUML Class diagrams](https://plantuml.com/class-diagram).
