<script setup>
import door from '../docs/previews/state-locker-door.png';
import nested from '../docs/previews/state.png';
</script>

# State diagrams

When can the locker open, and what locks it again? A **state** is a
condition something can stay in. A **transition** shows how it can
move from one state to another when an event occurs.

**Overview** · [Syntax reference](./diagrams/state/syntax.md) · [Examples and use cases](./diagrams/state/examples.md)

## Open and close a locker door

Follow the first arrow from the dot to **Locked**. Read
`scan [code active] / unlock` on the transition to **Door open**.
A scan is the **trigger**. The **guard** in brackets is the condition
that must hold. The **effect** after the slash is the action taken
on that transition. The locker can wait in Locked for another scan.

<DiagramFigure :src="door" :width="440"
  alt="An initial dot enters Locked. A scan with an active code unlocks the door. Closing the door returns to Locked."
  caption="Read the events on the lines that leave each state. The bracketed condition applies to that transition." />

[Run the locker door example](./diagrams/state/examples.md#open-and-close-a-locker-door).

## Model the locker's states

Inside **Pickup**, start again at its own filled dot. This frame is
a **composite state**, a state with an internal view of its own.
Trace the door closing to the inner final marker. The final marker
outside Pickup is at the level of the whole machine.

<DiagramFigure :src="nested" :width="396"
  alt="Locked leads to Pickup. Pickup contains its own initial marker, Check and Door open states, and a final mark."
  caption="Read the outer and inner marks within their own state scopes." />

[Run the composite state example](./diagrams/state/examples.md#model-the-locker-s-states).
Use an [Activity diagram](./activity.md) for work such as checking
a code and recording the attempt.
[OMG UML 2.5.1 §§14.2.3–14.2.4](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

What happens on the opening transition if someone scans an expired code?

::: details Read the answer
The scan supplies the trigger, but the guard `[code active]` is false. That transition cannot fire, so the door stays Locked in this two-state example.
:::
