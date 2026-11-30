# Ordered classifier compartments

Use `memberCompartments` when fields, methods, and prose should appear in
a particular order. Each entry carries a title, a separator style, and
its rows. The `attribute` and `operation` rows accept the shared member
form with optional visibility, type, and link. A `literal` row supplies
display prose. Constraints remain in the classifier's `constraints` array.

The separator can be `none`, `solid`, `dotted`, `double`, or `thin`.
The title fits into an opening in the separator. Its placement and the body
rows use the renderer's measured text widths and heights.

Drawing XMI retains field and method rows in their authored order. Row
identities follow their compartment and row indices, so view filtering or
line wrapping has no effect on the exported identities.

```js
import { diagram, renderSvg } from '@inkstick/core';

const record = diagram('class').class('Record', 'Dispatch record', {
  memberCompartments: [{
    title: 'Tracking fields',
    separator: 'dotted',
    rows: [{ kind: 'attribute', member: { name: 'receipt', type: 'String' } }],
  }],
});

const svg = await renderSvg(record);
```

Run `npm run examples -- ordered-classifier-compartments` for the
[multi-compartment JSON example](../examples/ordered-classifier-compartments.json).

UML 2.5.1 §9.2.4.1 defines the classifier box and its compartments.
The separator variants follow PlantUML Class, “Advanced class body”.
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Class diagrams](https://plantuml.com/class-diagram)
