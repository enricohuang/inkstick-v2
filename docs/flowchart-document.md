# Document symbols in Flowchart views

Run `npm run examples -- flowchart-document` to draw a release slip
between two workflow steps. Open `examples/flowchart-document.json` and
change `direction` to `right` to see the same directed flows reach the
straight sides of the symbol.

Use `kind: "document"` on a node in a Flowchart. The measured caption
sits above the wavy lower edge. Use ordinary `control-flow` edges for
the incoming and outgoing steps and the usual `style` fields for fill
and stroke.

```js
import { diagram, render } from '@inkstick/core';

const model = diagram('flowchart')
  .node('process', 'Check', 'Approve the shipment')
  .node('document', 'Slip', 'Prepare release slip')
  .connect('Check', 'Slip', 'control-flow');
const { svg } = await render(model);
```

[Runnable example](../examples/flowchart-document.json) · [ISO 5807:1985 Flowchart symbols](https://www.iso.org/standard/11955.html) · [SVG 2 §9.3.6 cubic curves](https://www.w3.org/TR/SVG2/paths.html#PathDataCubicBezierCommands)
