<script setup>
import figure1 from '../docs/previews/use-case.png';
</script>

# Use Case diagrams

Use a Use Case diagram to show what a person or external system expects to accomplish at a system boundary. Here a recipient collects a parcel from a locker and may request help.

## Show the recipient’s goals

Run the command from the [built checkout](./quickstart.md).

<<< ../examples/use-case.ink

```sh
node dist/cli.js render examples/use-case.ink --renderer inkstick --scale 2 --no-metadata -o output/use-case.png
```

<DiagramFigure :src="figure1" :width="383"
  alt="Recipient stands outside the Parcel locker rectangle. The Collect parcel ellipse inside the boundary includes Verify pickup code. Request help has an Extend arrow toward Collect parcel."
  caption="The subject frame lists the locker’s use cases. The actor’s line reaches the collection goal." />

`actor Recipient` creates the external role. The rectangle encloses the
three goals of the subject. Parentheses and the `usecase` keyword both
declare use-case ellipses here. `as` provides an alias for later edges.

`Recipient -- Collect` connects the actor to the goal. The Include arrow
goes from Collect to Verify because collection includes verification.
The Extend arrow starts at Help and points to Collect because Help adds
behavior to the collection use case. Use a [Sequence diagram](./sequence.md)
to show the order of messages for one scenario.
[OMG UML 2.5.1 Chapter 18](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Use Case spelling](https://plantuml.com/use-case-diagram)
