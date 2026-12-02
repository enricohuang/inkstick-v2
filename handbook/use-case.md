<script setup>
import figure1 from '../docs/previews/use-case.png';
</script>

# Use Case diagrams

What can a recipient do at the locker? A **use case** names a goal or
behavior a system offers. The diagram places those goals inside the
system's boundary and shows who takes part from the outside.

## Show the recipient’s goals

Run the command from the [built checkout](./quickstart.md).

<<< ../examples/use-case.ink

```sh
node dist/cli.js render examples/use-case.ink --renderer inkstick --scale 2 --no-metadata -o output/use-case.png
```

<DiagramFigure :src="figure1" :width="383"
  alt="Recipient stands outside the Parcel locker rectangle. The Collect parcel ellipse inside the boundary includes Verify pickup code. Request help has an Extend arrow toward Collect parcel."
  caption="The subject frame lists the locker’s use cases. The actor’s line reaches the collection goal." />

Start at the stick figure outside the rectangle. Recipient is the
**actor**, the role taking part in collection. Follow the solid line
from Recipient to the Collect parcel oval inside the Parcel locker
boundary. In source that line is `Recipient -- Collect`.

Parentheses and `usecase` both create ovals here. The alias after `as`
is the name used in the arrows. Read the two dashed arrows by their labels
and their tips.

- **Include** points from Collect parcel to Verify pickup code. Collection
  uses verification as part of its behavior.
- **Extend** points from Request help to Collect parcel. Requesting help
  adds behavior to the collection use case when help is needed.

To follow the steps for an approved or expired code, continue to the
[parcel pickup Sequence](./sequence.md#model-a-parcel-pickup).
[OMG UML 2.5.1 Chapter 18](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Use Case spelling](https://plantuml.com/use-case-diagram)
