<script setup>
import lookup from '../docs/previews/sequence.png';
import pickup from '../docs/previews/sequence-parcel-pickup.png';
</script>

# Sequence diagrams

Use a Sequence diagram when the order of messages matters. Read the
interaction downward. The columns identify participants, and the rows
show when each call or reply occurs relative to the other events.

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

A `participant` appears as a box over a dashed lifeline. Use the alias to
address the participant in a message. With arrows pointing right in the
source, the sender is on the left of the arrow token and the receiver is
on the right. `->` sends a call and `-->` sends a reply in this form.
The drawing points toward the receiver even when its column is to the
left of the sender.

## Model a parcel pickup

A recipient scans a code at a locker terminal. The pickup service checks
it against a parcel register and asks the terminal to open a compartment
or request a replacement code.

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

`autonumber` adds a number to each message caption in source order.
`activate Pickup` starts the service's execution span after it receives
`Verify code`. `deactivate Pickup` ends it after the alternatives.
Look for a narrow bar on the service lifeline across the register lookup
and both alternatives. The reply from Register points left in the rendered
scene because Register is the last column.

### Show alternate outcomes

`alt Code approved` begins a combined fragment with an operand for
approved codes. `else Code expired` begins the next operand, separated
by a dashed horizontal rule, and `end` closes the frame. The approved
path records the collection and prompts pickup. The expired path requests
a new code. The captions describe the guards for human readers. The
renderer lays out the alternatives shown by the source.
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

Try a [nested loop](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-branches.ink),
[interaction references across pages](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-references.ink),
or [messages across a diagram boundary](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-boundaries.ink).
