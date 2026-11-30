# Signal, event, and object nodes

Activity and Interaction Overview actions can select an explicit
`actionType`. Use `send-signal` for the convex send glyph,
`accept-event` for the concave accept glyph, and
`accept-time-event` for the hourglass. The hourglass keeps its
caption above the visible symbol, with arrow endpoints on the symbol.

An `object-node` can use `objectNodeNotation: "signal"` to show
its signal view. Connections to an ObjectNode use `object-flow`.
The notation and caption can describe data, and typed Signal, Event,
or Trigger references belong in the native UML model.

```js
import { diagram, renderSvg } from '@inkstick/core';

const receipt = diagram('activity')
  .action('accept', 'Accept delivery', { actionType: 'accept-event' })
  .objectNode('record', 'receipt: Delivery', { objectNodeNotation: 'signal' })
  .action('wait', 'Wait for sign-off', { actionType: 'accept-time-event' })
  .connect('accept', 'record', 'object-flow')
  .connect('record', 'wait', 'object-flow');

await renderSvg(receipt);
```

Run `npm run examples -- workflow-signal-actions` for
[signal delivery with an object flow and a timed action](../examples/workflow-signal-actions.json).

[OMG UML 2.5.1 §§15.4.4.1, 16.3.4.3, and 16.10.4](https://www.omg.org/spec/UML/2.5.1/PDF)
