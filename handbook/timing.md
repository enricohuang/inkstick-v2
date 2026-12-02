<script setup>
import figure1 from '../docs/previews/timing-categorical.png';
import figure2 from '../docs/previews/timing.png';
</script>

# Timing diagrams

Use a Timing diagram when elapsed time or the state at a particular instant matters. Tracks share a ruler, so vertical alignment across two tracks marks the same time.

## Follow a cold storage monitor

Run the commands from the [built checkout](./quickstart.md). The two signals describe a compressor and a door contact.

<<< ../examples/timing-categorical.ink

```sh
node dist/cli.js render examples/timing-categorical.ink --renderer inkstick --scale 2 --no-metadata -o output/timing-categorical.png
```

<DiagramFigure :src="figure1"
  alt="Compressor and Door contact have labeled state rows on a common ruler. At time 3 the compressor changes to Paused and the door changes to Closed."
  caption="The solid trace in each track shows its active state. Both transitions at time 3 line up on the ruler." />

`robust "Compressor" as cooling` names a categorical track with separate
state rows. A `has` list declares the available states in row order, while
`cooling is Idle` supplies the pre-time state. A line such as `@-2.5`
sets the current time for the following assignments. The first cursor
starts this window at −2.5 ms.

Follow the compressor's solid line from Running to Paused at `@3`. The
two assignments immediately after that cursor change the door to Closed
at the same instant. Use the track aliases in assignments and read actual
values against the ruler rather than counting the changes.

## Measure an elevator’s response

Use the JSON form for a message between two track coordinates and a displayed duration constraint.

<<< ../examples/timing.json

```sh
node dist/cli.js render examples/timing.json --renderer inkstick --scale 2 --no-metadata -o output/timing.png
```

<DiagramFigure :src="figure2"
  alt="The Call button and Elevator tracks share a ruler in seconds. An arrow connects the press at time zero to the elevator at time one. A constraint spans from zero to ten."
  caption="The diagonal arrow spans the request, and the duration annotation spans the interval from the press to arrival." />

The window starts at `startTime: -2` and lasts 12 seconds, ending at
time 10. Each `changes` item specifies a new state and its absolute
`at` coordinate. A message endpoint combines a `track` ID with a time.
The request arrow runs from the button at 0 to the elevator at 1.
The constraint endpoints run from the button at 0 to the elevator at 10,
and the label describes the duration condition.

Choose the track kind that matches the signal. The source examples show
a [two-state signal](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-binary.ink),
[analog samples](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-analog.ink),
and a [periodic clock](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-clock.ink).
[Timing authoring guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/agent-reference.md#timing-diagrams) ·
[OMG UML 2.5.1 §17.11](https://www.omg.org/spec/UML/2.5.1/PDF)
