<script setup>
import figure1 from '../docs/previews/timing-categorical.png';
import figure2 from '../docs/previews/timing.png';
</script>

# Timing diagrams

How long was the door open? A Timing diagram lets you read an exact time
or measure an interval. Each **track** belongs to one signal or object.
All tracks share a ruler, so two changes lined up vertically happen at
the same time. A [Sequence diagram](./sequence.md) tells you the order
of messages.

## Follow a cold storage monitor

Run the commands from the [built checkout](./quickstart.md). Start with
the Door contact track. Find where the trace changes to Open,
then follow it back to Closed. Read both changes against the same ruler.

<<< ../examples/timing-categorical.ink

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

Now follow an elevator request across two tracks. Start with the button
press at 0 seconds. Read the arrow to see when the elevator receives
the request, then use the marked interval to read the allowed arrival time.

<<< ../examples/timing.json

```sh
node dist/cli.js render examples/timing.json --renderer inkstick --scale 2 --no-metadata -o output/timing.png
```

<DiagramFigure :src="figure2"
  alt="The Call button and Elevator tracks share a ruler in seconds. An arrow connects the press at time zero to the elevator at time one. A constraint spans from zero to ten."
  caption="The diagonal arrow spans the request, and the duration annotation spans the interval from the press to arrival." />

The diagonal arrow connects the button at 0 to the elevator at 1. In
JSON each endpoint combines a `track` ID with an `at` coordinate.
The duration constraint is the other annotation stretching from the
button press at 0 to the arrival at 10. Read its label for the time rule.
The ruler starts at `startTime: -2` and lasts `duration: 12` seconds,
so it shows the two seconds before the press as well.

Choose the track kind that matches the signal. The source examples show
a [two-state signal](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-binary.ink),
[analog samples](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-analog.ink),
and a [periodic clock](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing-clock.ink).
[Timing authoring guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/agent-reference.md#timing-diagrams) ·
[OMG UML 2.5.1 §17.11](https://www.omg.org/spec/UML/2.5.1/PDF)
