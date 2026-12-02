<script setup>
import monitor from '../docs/previews/timing-categorical.png';
import elevator from '../docs/previews/timing.png';
</script>

# Timing diagrams

How long did a door stay open? A Timing diagram places one or more
signals on the same time ruler. Each **track** describes a signal or
object. Follow its trace to see how the value changes.

**Overview** · [Syntax reference](./diagrams/timing/syntax.md) · [Examples and use cases](./diagrams/timing/examples.md)

## Follow a cold storage monitor

Start in the Door contact track. Find the change to **Open** and
read its time on the ruler. Find the change back to **Closed** at
3 ms. The opening was at 0, so the door stayed open for 3 ms.
The compressor changes to Paused at that same 3 ms mark.

<DiagramFigure :src="monitor"
  alt="Compressor and Door contact share a time ruler. The door opens at 0 ms. At 3 ms it closes and the compressor pauses."
  caption="Read elapsed time along the ruler. Changes aligned across tracks occur at the same time." />

[Run the cold storage example](./diagrams/timing/examples.md#follow-a-cold-storage-monitor).

### Try a door that opens one millisecond later

[Change the opening time and measure the new interval](./diagrams/timing/examples.md#try-a-door-that-opens-one-millisecond-later).

## Measure an elevator’s response

Follow the request arrow from the button at 0 s to the elevator at
1 s. The elevator's trace reaches **arrived** at 10 s. The separate
annotation shows the requirement to arrive within 10 seconds.

<DiagramFigure :src="elevator"
  alt="A request arrow links the button press at 0 seconds to the elevator at 1 second. An arrival constraint extends from 0 to 10 seconds."
  caption="Read the arrow as a timed exchange and the duration annotation as the arrival requirement." />

[Run the elevator example](./diagrams/timing/examples.md#measure-an-elevator-s-response).
Use a [Sequence diagram](./sequence.md) when ordering and participants
matter more than measuring each interval.
[OMG UML 2.5.1 §17.11](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

When the elevator receives the request, how much of the arrival window has elapsed?

::: details Read the answer
Read the message endpoints against the ruler. The button is pressed at 0 s and the request reaches the elevator at 1 s. One second of the ten-second window has elapsed, leaving nine seconds until the deadline.
:::
