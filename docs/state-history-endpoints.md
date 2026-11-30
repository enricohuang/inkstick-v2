# State history endpoints

Use `[H]` to refer to shallow History and `[H*]` for deep History in a
compact State diagram. Each marker identifies one pseudostate in its
own State or Region. You can write a transition in either direction.
Its source and target follow the arrow.

```plantuml
state Intake {
  state Queued
  state Reviewing
  [H] --> Queued : resume intake
  [H*] --> Reviewing : resume review
  Queued --> Reviewing : accept
}
```

Add `state Resume <<history>>` inside `Intake` to give that History
vertex an alias. Existing `[H]` endpoints in the owner then refer to
`Resume`, even when the alias declaration comes later.

Run `npm run examples -- source-state-history-endpoints` for the
[compact intake example](../examples/source-state-history-endpoints.ink).
[PlantUML State, History](https://plantuml.com/state-diagram) ·
[OMG UML 2.5.1 §§14.2.3.4.4 and 14.2.4.6](https://www.omg.org/spec/UML/2.5.1/PDF)

## Name the containing State

Write `Intake[H]` or `Intake[H*]` to reach a History vertex in a
sequential composite from outside its block. Write the marker
immediately after the name, with no spaces. A scoped name such as
`Station.Intake[H]` selects a nested State. The endpoint reuses a
matching History vertex in that scope when one is already present.

Run `npm run examples -- source-qualified-state-history` for
[external transitions to intake History](../examples/source-qualified-state-history.ink).
[PlantUML State, History](https://plantuml.com/state-diagram)

## Select a concurrent State's History

A transition with an endpoint on a concurrent State can set
`sourceHistory` or `targetHistory` to `"shallow"` or `"deep"`.
The endpoint ID remains the owning State. Give it at least two
direct Region children. A State with no explicit `regionLayout`
uses stacked Regions for this view.

```js
import { diagram, renderSvg } from '@inkstick/core';

const packaging = diagram('state')
  .state('Paused')
  .state('Preparing')
  .region('Packing', 'Packing', { parent: 'Preparing' })
  .region('Labeling', 'Labeling', { parent: 'Preparing' })
  .connect('Paused', 'Preparing', 'transition', { trigger: 'resume', targetHistory: 'deep' });

await renderSvg(packaging);
```

Each depth has one displayed symbol above the Region bands.
The SCXML diagram profile and State XMI retain the selector as
passive transition data. For executable SCXML, specify History
vertices and default transitions inside the relevant Regions.

Run `npm run examples -- canonical-orthogonal-state-history` for
[the concurrent packing example](../examples/canonical-orthogonal-state-history.json).
[OMG UML 2.5.1 §14.2.3.4.4](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[W3C SCXML 1.0 §3.10](https://www.w3.org/TR/2015/REC-scxml-20150901/#history)

Compact source accepts the same qualified markers over a concurrent
State. Write `Paused --> Preparing[H*]` to select deep History.
`Preparing[H] <-- Paused` selects shallow History at the same
semantic target. Inside each Region, an unqualified `[H]` still
identifies that Region's own History vertex.

Run `npm run examples -- source-orthogonal-state-history` for
[the resumed packing example](../examples/source-orthogonal-state-history.ink).
[PlantUML State, History and Concurrent state](https://plantuml.com/state-diagram)
