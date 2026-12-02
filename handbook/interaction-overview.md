<script setup>
import figure1 from '../docs/previews/interaction-overview.png';
</script>

# Interaction Overview diagrams

When does a lookup lead to confirmation, and when does the system retry?
An Interaction Overview diagram treats whole exchanges as steps in a
larger scenario. A box with a `ref` tab names an interaction at that step.
Use a separate Sequence diagram to show the messages inside that step.

## Coordinate lookup and confirmation

Run the commands from the [built checkout](./quickstart.md).

<DiagramFigure :src="figure1" :width="490"
  alt="An initial mark leads to a ref frame for Look up availability. The reservation decision loops to that frame on retry or reaches Send confirmation and the final mark on accepted."
  caption="The decision either returns to availability lookup or continues to confirmation." />

Start at the filled dot. The first `interaction` box is Look up
availability. The diamond asks whether a reservation was accepted.
Follow **retry** back to lookup, or follow **accepted** through Send
confirmation and on to the final mark.

Here is the edge for the retry path. `Ready` is the ID of the decision
and `Search` is the ID of Look up availability. The `guard` field supplies
the label on the branch.

```json
{"from": "Ready", "to": "Search", "kind": "control-flow", "guard": "retry"}
```

<<< ../examples/interaction-overview.json

```sh
node dist/cli.js render examples/interaction-overview.json --renderer inkstick --scale 2 --no-metadata -o output/interaction-overview.png
```

### Try ending a declined reservation

```sh
mkdir -p output
cp examples/interaction-overview.json output/declined-reservation.json
```

Replace the retry edge shown at the start of this section with this edge.

```json
{"from": "Ready", "to": "End", "kind": "control-flow", "guard": "declined"}
```

```sh
node dist/cli.js render output/declined-reservation.json -o output/declined-reservation.svg
```

Check that **declined** now reaches the final mark and that **accepted**
still leads to confirmation. Use a [Sequence diagram](./sequence.md)
to show messages inside one exchange and an [Activity diagram](./activity.md)
to follow individual actions.
[OMG UML 2.5.1 §§17.7 and 17.10](https://www.omg.org/spec/UML/2.5.1/PDF)
