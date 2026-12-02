<script setup>
import retry from '../docs/previews/interaction-overview.png';
</script>

# Interaction Overview diagrams

Which exchange follows the availability check, and when should it
repeat? An Interaction Overview diagram treats whole exchanges as
steps in a scenario. A frame with a `ref` tab names the exchange to
carry out at that step.

**Overview** · [Syntax reference](./diagrams/interaction-overview/syntax.md) · [Examples and use cases](./diagrams/interaction-overview/examples.md)

## Coordinate lookup and confirmation

Start at the filled dot and follow the arrow to the first frame,
**Look up availability**. The diamond asks whether the reservation
was accepted. Follow **retry** back to the lookup or **accepted**
through **Send confirmation**. The guarded arrows describe the
choices between named exchanges.

<DiagramFigure :src="retry" :width="490"
  alt="The flow begins at availability lookup. Its decision leads back to lookup on retry or proceeds through confirmation to the final mark on accepted."
  caption="Follow the flow from one exchange to the next. The branch condition tells you when to go back." />

The reference frame gives an exchange a name. Use a
[Sequence diagram](./sequence.md) to open up one exchange and read
the messages inside it. Use [Activity](./activity.md) for a
flow of individual actions.
[Run the retry example](./diagrams/interaction-overview/examples.md#coordinate-lookup-and-confirmation).
[OMG UML 2.5.1 §§17.7 and 17.10](https://www.omg.org/spec/UML/2.5.1/PDF)

### Try ending a declined reservation

[Change the retry path so a declined reservation ends the flow](./diagrams/interaction-overview/examples.md#try-ending-a-declined-reservation).

## Check your reading

On a retry, does the scenario send a confirmation before looking up availability again?

::: details Read the answer
Follow the **retry** arrow from the decision. It goes directly back to **Look up availability**. The **accepted** path reaches **Send confirmation**.
:::
