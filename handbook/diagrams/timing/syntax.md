# Timing diagrams — Syntax

[Overview](../../timing.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text or canonical JSON to draw signals over a shared time window. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/timing-categorical.ink

```sh
node dist/cli.js compile examples/timing-categorical.ink
```

Find the `door` track with Open at 0 and Closed at 3. The time unit is
`ms`. [Render the cold storage monitor](./examples.md#follow-a-cold-storage-monitor).

## Declare a track and record its changes

| Task | Compact form | Meaning |
| --- | --- | --- |
| Name a categorical track | `robust "Door contact" as door` | Declare the visible name and the alias used in state assignments. |
| Set the displayed states | `door has Closed, Open` | Reserve a row for each state in that order. |
| Move the shared time cursor | `@3` | Subsequent assignments at that cursor use time 3. |
| Change a track's state | `door is Closed` | Record the state beginning at the current time. |
| Declare a periodic signal | `clock "Sample clock" as sample with period 4 pulse 1 offset 2` | Set the period, width of the high pulse, and time of the first pulse. |

An assignment before the first cursor supplies the pre-window state.
If a track changes at the first coordinate, read that change as its
state at the start of the ruler.
[See the periodic sampling case](./examples.md#mark-when-the-conveyor-samples-a-signal).
The [Timing authoring guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/agent-reference.md#timing-diagrams)
covers other kinds of track, named time cursors and relative positions.

## Set the time window and annotate it

Canonical JSON uses `unit`, `startTime`, and `duration` for the
shared window. Give each track an ID. Its entries in `changes`
use absolute `at` coordinates in that window. A message or constraint
uses two endpoints, each with a `track` ID and its own `at` coordinate.
Use `messages` to show signals between tracks and `constraints` to
label the required interval.
[Read the complete elevator model](./examples.md#measure-an-elevator-s-response).
[Time ruler options](https://github.com/enricohuang/inkstick-v2/blob/main/docs/timing-ruler.md)
· [PlantUML Timing syntax](https://plantuml.com/timing-diagram) ·
[OMG UML 2.5.1 §17.11](https://www.omg.org/spec/UML/2.5.1/PDF)
