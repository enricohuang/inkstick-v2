# Invisible graph layout groups

Use `layoutGroups` to request proximity between existing nodes. A group
has a list of node IDs. It creates no visible frame or new UML owner.
Nested groups pack their smaller units first. If two groups partially
overlap, the later request gets the shared members and validation reports
the overlap. Fixed swimlane and State Region placement can take precedence.

```js
import { diagram, renderSvg } from '@inkstick/core';

const storage = diagram('class', { direction: 'right' })
  .class('Requester')
  .class('Cache')
  .class('Store')
  .together(['Cache', 'Store'])
  .connect('Requester', 'Cache', 'directed-association')
  .connect('Cache', 'Store', 'directed-association');

await renderSvg(storage);
```

Run `npm run examples -- canonical-layout-groups` to render a
[nested group with an attached note](../examples/canonical-layout-groups.json).
Measured groups preserve node IDs, relationship ends, and UML ownership.
Hidden nodes keep their space. Removed nodes drop out of the measured
groups without changing the original model.

[PlantUML Class, Help on layout](https://plantuml.com/class-diagram) ·
[OMG UML 2.5.1 §7.4.3.1](https://www.omg.org/spec/UML/2.5.1/PDF)
