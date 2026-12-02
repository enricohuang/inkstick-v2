<script setup>
import figure1 from '../docs/previews/state.png';
</script>

# State diagrams

Use a State diagram to describe how one entity changes over time. Here the parcel locker starts locked, enters a nested pickup sequence when asked, and opens only on a scan with an active code.

## Model the locker's states

Run the command from the [built checkout](./quickstart.md).

<<< ../examples/state.ink

```sh
node dist/cli.js render examples/state.ink --renderer inkstick --scale 2 --no-metadata -o output/state.png
```

<DiagramFigure :src="figure1" :width="396"
  alt="An initial dot leads to Locked. Pickup contains an initial dot, Check, Door open, and a final marker. The scan transition between Check and Door open has a guard and an unlock effect."
  caption="Read the outer workflow first, then follow the checks inside Pickup from that state's own initial mark." />

A `[*]` at the start of a transition denotes an initial point. A
`[*]` at its end denotes a final mark. The braces in `state Pickup { ... }`
give the composite state its own nested states and endpoints.
`state "Door open" as Open` sets the caption and provides the ID used in
transition rows. `Locked : entry / secure door` shows behavior on entry
as a row inside Locked.

Read `scan [code active] / unlock` as the trigger, guard, and effect.
The scan can take the transition when its guard holds, and the transition
carries the unlock effect. Inkstick displays those as distinct model
fields. The final mark inside Pickup belongs to that composite state,
while the final mark reached by `complete` belongs to the outer machine.
[OMG UML 2.5.1 Chapter 14](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[State transition adornments](https://github.com/enricohuang/inkstick-v2/blob/main/docs/state-transition-adornments.md) ·
[State Regions](https://github.com/enricohuang/inkstick-v2/blob/main/docs/state-regions.md)
