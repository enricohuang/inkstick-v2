# Parallel Sequence messages

Set `parallel: true` on a message to align its send point with the
preceding message's view row. Source order still controls numbering and
execution. Slanted messages keep their receive offset, and separate
groups, operands and pages have their own rows.

Use `parallel` in versioned JSON or as a builder option.

```js
import { diagram, renderSvg } from '@inkstick/core';

const pickup = diagram('sequence')
  .participant('Dock').participant('Driver')
  .participant('Office').participant('Archive')
  .message('Dock', 'Driver', 'Arrange pickup')
  .message('Archive', 'Office', 'Retain manifest', { parallel: true });
const svg = await renderSvg(pickup);
```

In compact source, put `&` before a message or `return` to request
the preceding send row. If the message defines a duration anchor,
place `&` before the anchor. A leading qualifier has no preceding
row to align with. `!pragma teoz true` is accepted for portable
source. Image style and font selection continue to use the normal
renderer options.

Run `npm run examples -- sequence-parallel-source` for the compact
workflow. [Dispatch source](../examples/sequence-parallel-source.ink)

The renderer shares a send row when the shafts have room. Shafts that
would cover the same segment use separate rows and produce a diagnostic
on the affected message. Each caption also keeps room for its measured
type and wraps independently.

Run `npm run examples -- sequence-parallel-message-rows` to render
the two simultaneous requests with both drawing backends.
[Runnable pickup example](../examples/sequence-parallel-message-rows.json)

PlantUML documents this view convention under “Parallel messages (with teoz)”.
UML 2.5.1 §§17.4.3.2–17.4.3.4 define the directed message ends and
their occurrences. [PlantUML Sequence diagrams](https://plantuml.com/sequence-diagram) · [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

A coincident shaft warning points to the ampersand in compact source.
The warning travels with SDK, CLI and terminal output. Run
`npm run examples -- sequence-parallel-diagnostics` for a reply that
moves below the original message. [Compact collision example](../examples/sequence-parallel-diagnostics.ink)
