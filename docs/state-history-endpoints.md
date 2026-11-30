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
[OMG UML 2.5.1 §§14.2.3.5 and 14.2.4.6](https://www.omg.org/spec/UML/2.5.1/PDF)

## Name the containing State

Write `Intake[H]` or `Intake[H*]` to reach a History vertex in a
sequential composite from outside its block. Write the marker
immediately after the name, with no spaces. A scoped name such as
`Station.Intake[H]` selects a nested State. The endpoint reuses a
matching History vertex in that scope when one is already present.

Run `npm run examples -- source-qualified-state-history` for
[external transitions to intake History](../examples/source-qualified-state-history.ink).
[PlantUML State, History](https://plantuml.com/state-diagram)
