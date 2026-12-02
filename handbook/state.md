<script setup>
import figure1 from '../docs/previews/state.png';
import doorFigure from '../docs/previews/state-locker-door.png';
</script>

# State diagrams

When can the locker open, and what locks it again? A **state** is a
condition the locker can stay in, such as Locked. A **transition** shows
when it can move from one state to another.

## Open and close a locker door

Run the commands from the [built checkout](./quickstart.md). Start with
two states. From the filled initial dot, the first arrow enters Locked.
A valid scan opens the door. Closing it returns the locker to Locked.

<<< ../examples/state-locker-door.ink

```sh
node dist/cli.js render examples/state-locker-door.ink --renderer inkstick --scale 2 --no-metadata -o output/state-locker-door.png
```

<DiagramFigure :src="doorFigure" :width="440"
  alt="An initial dot points to Locked. A guarded scan can reach Door open, and closing the door returns to Locked."
  caption="Read one arrow to open, then follow the other arrow back to Locked." />

The label `scan [code active] / unlock` has three parts. Scanning is the
**trigger** for considering the change. The bracketed **guard** is the
condition that must hold. The **effect** after the slash is the action
on the transition. The locker can stay in Locked while awaiting a scan.

## Model the locker's states

Add the steps of a pickup inside one outer state. Locate the frame
named Pickup, then find the filled dot and end mark inside it.

<<< ../examples/state.ink

```sh
node dist/cli.js render examples/state.ink --renderer inkstick --scale 2 --no-metadata -o output/state.png
```

<DiagramFigure :src="figure1" :width="396"
  alt="An initial dot leads to Locked. Pickup contains an initial dot, Check, Door open, and a final marker. The scan transition between Check and Door open has a guard and an unlock effect."
  caption="Read the outer workflow first, then follow the checks inside Pickup from that state's own initial mark." />

A line starting with `[*]`, such as `[*] --> Locked`, draws an arrow
from an initial point. A line pointing to `[*]`, such as
`Pickup --> [*] : complete`, draws an arrow to a final mark.
The braces in `state Pickup { ... }`
put Check and Door open inside Pickup. This makes Pickup a
**composite state**, a state with an internal view of its own.
`state "Door open" as Open` sets the caption and short ID. The line
`Locked : entry / secure door` describes what happens upon entering Locked.

Follow the inner arrows from Check to Door open. Closing the door reaches
the inner final mark. The outer arrow from Pickup reaches a different
final mark, at the level of the whole diagram. Use an
[Activity diagram](./activity.md) when you need to follow the work itself.
[OMG UML 2.5.1 Chapter 14](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[State transition adornments](https://github.com/enricohuang/inkstick-v2/blob/main/docs/state-transition-adornments.md) ·
[State Regions](https://github.com/enricohuang/inkstick-v2/blob/main/docs/state-regions.md)
