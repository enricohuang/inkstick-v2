<script setup>
import lookup from '../docs/previews/sequence.png';
import pickup from '../docs/previews/sequence-parcel-pickup.png';
</script>

# Sequence diagrams

Who sends the first message, and what comes back? Use a Sequence diagram
when you need to answer that question. Find the people or systems named
across the top, then read the arrows down the page.

## Look up an item

Run the commands from the [built checkout](./quickstart.md). Reader asks
Library for an item, and Library replies.

<<< ../examples/sequence.ink

```sh
node dist/cli.js render examples/sequence.ink --renderer inkstick --scale 2 --no-metadata -o output/sequence.png
```

<DiagramFigure :src="lookup" :width="452"
  alt="Reader and Library each have a vertical lifeline. A solid lookup arrow points from Reader to Library and a dashed found arrow points back."
  caption="The lookup comes first. The dashed reply below it returns to Reader." />

A **participant** is a person or system taking part. The dashed vertical
line under its name is its **lifeline**, which gives each message a place
along the interaction. The line `Reader -> Library: lookup` uses the
aliases to say who sends the call and who receives it. The text after the
colon becomes the arrow's caption.

Now read `Library --> Reader: found`. The dashed reply arrowhead points to
Reader. The reply's lower position shows that it happens after the call.
The visual arrow can point left or right depending on the participants'
positions.

### Try a lookup that finds nothing

```sh
mkdir -p output
cp examples/sequence.ink output/lookup-without-result.ink
```

Replace `Library --> Reader: found` with `Library --> Reader: no match`.

```sh
node dist/cli.js render output/lookup-without-result.ink -o output/lookup-without-result.svg
```

Check the lower arrow. Its caption reads **no match**, it stays dashed,
and its arrowhead still points to Reader.

## Model a parcel pickup

Follow a scan at a parcel locker from top to bottom. The first four arrows
show the same check in every case. The large frame underneath shows how
the interaction continues when the code is approved or expired.

<<< ../examples/sequence-parcel-pickup.ink

```sh
node dist/cli.js render examples/sequence-parcel-pickup.ink --renderer excalidraw --scale 2 --no-metadata -o output/sequence-parcel-pickup.png
```

<DiagramFigure :src="pickup"
  alt="Four lifelines show ten numbered messages, a highlighted service activation, and an alt frame split into approved and expired-code branches."
  caption="Follow the four shared messages first, then read the operand whose guard describes the outcome." />

### Declare the lifelines

Declare participants in left-to-right order. The example uses `actor` for
the recipient, `boundary` for the terminal, `control` for the pickup
service, and `database` for the register. These keywords select distinct
symbols. Quoted captions such as `"Pickup service"` appear in the drawing.
Aliases such as `Pickup` keep the message lines short.

### Send messages and show the service working

`autonumber` adds a number to each message caption in source order. The
narrow bar on the Pickup lifeline is an **activation**, the span during
which that participant is working. It starts at `activate Pickup` after
the service receives `Verify code` and ends at `deactivate Pickup` after
both alternatives.

### Show alternate outcomes

Read the frame as two possible groups of messages. Each group is an
**operand**, and its label gives the **guard**, or condition for following it.
In the source, `alt Code approved` opens the frame, `else Code expired`
starts the next group, and `end` closes it. Follow the upper group to see
the collection recorded or the lower group to see the request for a new
code. UML calls the whole frame a combined fragment.
[OMG UML 2.5.1 Chapter 17](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Sequence spelling](https://plantuml.com/sequence-diagram)

## Compile and render

```sh
node dist/cli.js compile examples/sequence-parcel-pickup.ink -o output/pickup.json
node dist/cli.js render output/pickup.json --renderer excalidraw -o output/pickup.svg
```

The compiled JSON has ordered `participants` and `events`. Each message
stores the sender and receiver's aliases. The alternative keeps separate
operand event lists. Use `compile` to inspect those facts before changing
the drawing style.

Use a [Communication diagram](./communication.md) to emphasize who is
connected to whom, or a [Timing diagram](./timing.md) to show measured time.

Try a [nested loop](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-branches.ink),
[interaction references across pages](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-references.ink),
or [messages across a diagram boundary](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-boundaries.ink).
