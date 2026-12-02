<script setup>
import figure1 from '../docs/previews/communication.png';
</script>

# Communication diagrams

Use a Communication diagram to emphasize which collaborators send messages to each other. Trace one library hold request from a patron through a lending desk to the catalog. The captions supply message order while the boxes emphasize the collaborators.

## Trace a library hold

Run the command from the [built checkout](./quickstart.md). Use drawing JSON for this family.

<<< ../examples/communication.json

```sh
node dist/cli.js render examples/communication.json --renderer inkstick --scale 2 --no-metadata -o output/communication.png
```

<DiagramFigure :src="figure1"
  alt="A Patron actor sends requestHold to the LendingDesk. The desk checks availability with Catalog, and Catalog sends a guarded recordHold message back."
  caption="Start at message 1 from Patron. Follow the arrows and the nested prefixes between the desk and catalog." />

This model uses an `actor`, an `object`, and a `component` for its
collaborators. Each `message` edge gives the sender in `from` and the
receiver in `to`. Message `1` starts the hold request. The dot in
`1.10a` gives the check a nested prefix under request `1`. The subsequent
caption `1.10b[available]` keeps its authored suffix and condition.
Inkstick displays the `sequence` string and `label` together.

In this source each directed path is a message. For an unmarked
collaborator connection, use the `link` edge kind. If the reader needs to
see events on chronological rows or a service activation, show that part
of the interaction as a [Sequence diagram](./sequence.md).
[OMG UML 2.5.1 §17.9](https://www.omg.org/spec/UML/2.5.1/PDF)
