<script setup>
import extension from '../../../docs/previews/use-case-extension.png';
import figure1 from '../../../docs/previews/use-case.png';
</script>

# Use Case diagrams — Examples and use cases

[Overview](../../use-case.md) · [Syntax reference](./syntax.md) · **Examples**

- [Show a recipient’s goals inside the locker boundary](#show-the-recipient-s-goals)
- [Add help only when a code is rejected](#extend-collection-when-a-code-is-rejected)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Show the recipient’s goals

<<< ../../../examples/use-case.ink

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
[parcel pickup Sequence](../../sequence.md#model-a-parcel-pickup).
[OMG UML 2.5.1 Chapter 18](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Use Case spelling](https://plantuml.com/use-case-diagram)

## Extend collection when a code is rejected

Verification is part of collecting a parcel. Help adds behavior when the scanned code is rejected. Give that extension a condition.

<<< ../../../examples/use-case-code-help.json

```sh
node dist/cli.js render examples/use-case-code-help.json --renderer inkstick --scale 2 --no-metadata -o output/use-case-extension.png
```

<DiagramFigure :src="extension" :width="720"
  alt="Collect parcel has an include arrow to Verify pickup code. A dashed extend arrow from Request help to Collect parcel carries the code rejected condition."
  caption="Read Include toward the behavior used by collection. Read Extend toward the use case that receives the help behavior." />

In the JSON, `Help` is the extending use case and `Collect` is the
extended use case. The `guard` field supplies **code rejected**. The
picture shows when help can augment collection. To show the order of
work after rejection, use the [Activity example](../../activity.md#choose-one-path-at-a-decision).
