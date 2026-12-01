# Parallel Sequence frames

Set `parallel: true` on a Group or Combined Fragment to align its top
with the preceding frame in the same group or operand. Frames that span
disjoint participants can share a top. If their measured outlines
intersect, the later frame moves below the obstruction and reports
`sequence-parallel-frame-overlap` at its `parallel` field. The following
message clears the entire band.

Use the Sequence builder to supply the same model.

```js
import { diagram, renderSvg } from '@inkstick/core';

const handoff = diagram('sequence')
  .participant('Desk').participant('Dock')
  .participant('Office').participant('Ledger')
  .group('Reserve the dock', row => row.message('Desk', 'Dock', 'Request the bay'))
  .group('Prepare the receipt', row => row.message('Office', 'Ledger', 'File it'),
    { parallel: true });

const svg = await renderSvg(handoff);
```

The frames keep their authored event order, operators and operands.
UML 2.5.1 §§17.6.3–17.6.4 define the Combined Fragment and the scope of
its ordered operands. PlantUML Sequence and Teoz provide the source
presentation convention. [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Teoz](https://plantuml.com/teoz)

Run `npm run examples -- sequence-parallel-frame-peers` to render
the Group and `opt` fragment in both drawing styles.
[Runnable handoff](../examples/sequence-parallel-frame-peers.json)

In compact source, prefix a `group`, `partition` or combined fragment
opener with `&`. The original caption, guard, paints and closing
`end` use the same syntax. The qualifier belongs to the frame as a
whole, with its source location at the ampersand.

Run `npm run examples -- sequence-parallel-frame-source` for the compact
version. [Compact handoff frames](../examples/sequence-parallel-frame-source.ink)

A frame can share a preceding message or note row. A parallel message
or note after a frame uses the frame heading, even when the frame
contains later messages. References, dividers and delays also supply
view rows. A section, page boundary, explicit space or lifetime
control ends that shared frame alignment.

Run `npm run examples -- sequence-shared-view-anchors` to align a
Group with a message and a release notice with a divider.
[Runnable dispatch example](../examples/sequence-shared-view-anchors.ink)

## Historical Par tab

[Historical Par tab](../examples/sequence-par2-tab.ink) uses `par2`
in compact source. The tab shows `par2` and the canonical
`operator` is still `par`. Use `notation: 'par2'` on a Par fragment
in JSON or in a Sequence builder's `.fragment()` options. Both
spellings use the same operands and rules for parallel interactions.
Use `& par` to align the opening row with a previous frame.
Run `npm run examples -- sequence-par2-tab`, or render the example
with `inkstick render - --format utxt < examples/sequence-par2-tab.ink`.

[PlantUML historical Par syntax](https://forum.plantuml.net/460/parallel-messages-in-sequence-diagram) · [OMG UML 2.5.1 §17.6.3.10](https://www.omg.org/spec/UML/2.5.1/PDF)
