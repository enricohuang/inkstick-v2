<script setup>
import clock from '../../../docs/previews/timing-clock.png';
import figure1 from '../../../docs/previews/timing-categorical.png';
import figure2 from '../../../docs/previews/timing.png';
</script>

# Timing diagrams — Examples and use cases

[Overview](../../timing.md) · [Syntax reference](./syntax.md) · **Examples**

- [Read how long a door stayed open](#follow-a-cold-storage-monitor)
- [Show a timed request and an arrival constraint](#measure-an-elevator-s-response)
- [Mark clock cycles and sample times](#mark-when-the-conveyor-samples-a-signal)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Follow a cold storage monitor

Start with
the Door contact track. Find where the trace changes to Open,
then follow it back to Closed. Read both changes against the same ruler.

<<< ../../../examples/timing-categorical.ink

```sh
node dist/cli.js render examples/timing-categorical.ink --renderer inkstick --scale 2 --no-metadata -o output/timing-categorical.png
```

<DiagramFigure :src="figure1"
  alt="Compressor and Door contact have labeled state rows on a common ruler. At time 3 the compressor changes to Paused and the door changes to Closed."
  caption="The solid trace in each track shows its active state. Both transitions at time 3 line up on the ruler." />

`robust "Compressor" as cooling` creates a track with one row for each
named state in its `has` list. A line such as `@-2.5` moves the time
cursor. The assignments that follow apply at that time until another
cursor line appears. Assignments before the first cursor give the
pre-time state, such as Idle for the compressor.

At `@3` the compressor moves from Running to Paused and the door moves
to Closed. Both changes line up. The door was Open from 0 to 3 ms.

### Try a door that opens one millisecond later

```sh
mkdir -p output
cp examples/timing-categorical.ink output/door-opens-later.ink
```

Change the `@0` line before `door is Open` to `@1`.

```sh
node dist/cli.js render output/door-opens-later.ink -o output/door-opens-later.svg
```

Check that the opening moves to time 1 and closing still occurs at
time 3. The open interval is now 2 ms. The compressor still pauses at
the same time as the closing.

## Measure an elevator’s response

How soon does the elevator receive the request, and when does it arrive?
Use the ruler in seconds to read both times.

<DiagramFigure :src="figure2"
  alt="The Call button and Elevator tracks share a ruler in seconds. An arrow connects the press at time zero to the elevator at time one. A constraint spans from zero to ten."
  caption="The request reaches the elevator at 1 second. The lower annotation marks the 10-second window from the button press at 0." />

Start at the button press at 0. The diagonal message arrow ends at 1.
Read the Elevator track to see it enter `arrived` at 10. The separate
duration annotation says to arrive within 10 seconds of the press.

In the JSON, `changes` records the state changes. The `messages` and
`constraints` entries specify their own endpoints using a `track` ID
and an `at` coordinate. The ruler starts at `startTime: -2` and lasts
`duration: 12` seconds, so it shows two seconds before the press.

<<< ../../../examples/timing.json

```sh
node dist/cli.js render examples/timing.json --renderer inkstick --scale 2 --no-metadata -o output/timing.png
```

Choose the track kind that matches the signal. The source examples show
a [two-state signal](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-binary.ink),
[analog samples](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-analog.ink),
and a [periodic clock](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-clock.ink).
[Timing authoring guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/agent-reference.md#timing-diagrams) ·
[OMG UML 2.5.1 §17.11](https://www.omg.org/spec/UML/2.5.1/PDF)

## Mark when the conveyor samples a signal

Show a repeating clock, the gate signal, and the marker at each recorded sample. Name the read point on the time ruler.

<<< ../../../examples/timing-clock.ink

```sh
node dist/cli.js render examples/timing-clock.ink --renderer inkstick --scale 2 --no-metadata -o output/timing-clock.png
```

<DiagramFigure :src="clock" :width="720"
  alt="Sample clock repeats above Sensor gate and Marker position. The read mark at 8 aligns with Sample recorded and the Accepted marker value."
  caption="Read across the sample ruler at read. The gate is high and the marker is Accepted." />

The sample clock has a period of 4, a high pulse of 1, and an
offset of 2. The cursor `@sample*2` multiplies the period
by 2 to place a change at time 8. The `as :read` suffix names
that ruler mark. The explicit clock offset controls the pulse
positions separately. The two tracks use the shared ruler so you
can compare a sample with the signal and the process state.
