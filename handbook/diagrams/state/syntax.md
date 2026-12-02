# State diagrams — Syntax

[Overview](../../state.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text or canonical JSON for states and transitions. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/state-locker-door.ink

```sh
node dist/cli.js compile examples/state-locker-door.ink
```

Find `Locked` and `Open` in `nodes`. On the transition from Locked
to Open, look for trigger `scan`, guard `code active`, and effect
`unlock`. [Render the door states](./examples.md#open-and-close-a-locker-door).

## Name states and label transitions

| Task | Compact form | Meaning |
| --- | --- | --- |
| Set the visible name and the link ID | `state "Door open" as Open` | Write `Open` on the arrow and display Door open in the box. |
| Enter the machine or a nested state | `[*] --> Locked` | The `[*]` at the start of the arrow identifies an initial point. |
| Exit to a final mark | `Pickup --> [*] : complete` | The same marker at the target end identifies a final point. |
| Describe a guarded event and its effect | `Locked --> Open : scan [code active] / unlock` | The arrow has a trigger, guard and effect. |
| Describe entering a state | `Locked : entry / secure door` | Place the entry behavior on Locked. |

## Place states inside larger states

`state Pickup { ... }` gives the enclosed states and markers an owner.
Use qualified IDs such as `Station.Opening` to address a declared
state from outside its scope. Within a composite state, `--` separates
stacked regions in the [station example](./examples.md#give-the-door-and-light-their-own-regions).
The compiled model creates separate `region` nodes.
[Concurrent regions and orientation](https://github.com/enricohuang/inkstick-v2/blob/main/docs/state-regions.md)
· [History endpoints](https://github.com/enricohuang/inkstick-v2/blob/main/docs/state-history-endpoints.md)

[OMG UML 2.5.1 §§14.2.3–14.2.4](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML State syntax](https://plantuml.com/state-diagram)
