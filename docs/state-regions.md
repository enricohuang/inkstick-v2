# Concurrent State Regions

In compact State source, put `--` between Regions inside a composite
State to stack their bands. Use `||` for side-by-side Regions.
The first separator selects the orientation for the entire State.

```plantuml
state Station {
  state Closed
  state Opening
  Closed --> Opening : unlock
  --
  state Standby
  state Lit
  Standby --> Lit : request
}
Station.Opening --> Station.Lit : opened
```

Each vertex belongs to the active Region. The State name supplies
the namespace for both Regions, so `Station.Opening` refers directly
to the declared vertex. Give every State in that namespace its own
alias. Anonymous History and entry/exit endpoints stay in their owning
Region.

The compact notation creates ordinary `region` nodes and sets
`regionLayout` on the State. Use the canonical [Region example](../examples/state-regions.json)
to give those Regions explicit IDs and captions or use a StateMachine
frame as their owner.

Run `npm run examples -- source-concurrent-state-regions` for the
[station example](../examples/source-concurrent-state-regions.ink).
[PlantUML State, Concurrent state](https://plantuml.com/state-diagram) ·
[OMG UML 2.5.1 §§14.2.3.2 and 14.2.4.4.1](https://www.omg.org/spec/UML/2.5.1/PDF)
