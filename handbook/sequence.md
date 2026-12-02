<script setup>
import lookup from '../docs/previews/sequence.png';
import pickup from '../docs/previews/sequence-parcel-pickup.png';
</script>

# Sequence diagrams

Who sends the first message, and what comes back? A Sequence diagram
shows an exchange among people, services, or other participants. Read
the arrows down the page to see the order of the exchange.

**Overview** · [Syntax reference](./diagrams/sequence/syntax.md) · [Examples and use cases](./diagrams/sequence/examples.md)

## Look up an item

The named boxes at the top identify the participants. Their vertical
**lifelines** give the arrows somewhere to start and end. Follow the
upper arrow from Reader to Library. Then follow the dashed reply below
it back to Reader.

<DiagramFigure :src="lookup" :width="452"
  alt="A solid lookup arrow points from Reader to Library. A lower dashed found arrow points back to Reader."
  caption="Read lookup first, then found. Arrowheads indicate the receiver." />

Left and right identify participants in this picture. The distance
between the arrows leaves the elapsed time unspecified. Use a
[Timing diagram](./timing.md) to read measured intervals.
[Run the lookup example](./diagrams/sequence/examples.md#look-up-an-item).

### Try a lookup that finds nothing

[Change the reply and check where its arrow points](./diagrams/sequence/examples.md#try-a-lookup-that-finds-nothing).

## Model a parcel pickup

Start with the four arrows above the large frame. They show the scan
and the check shared by both outcomes. Then read the condition of
each group of messages inside the frame.

<DiagramFigure :src="pickup"
  alt="Four lifelines show numbered messages, an activation on the Pickup service, and a frame split into approved and expired-code branches."
  caption="Read the scan and verification first. Then follow the group for the applicable code condition." />

[Run the parcel pickup example](./diagrams/sequence/examples.md#model-a-parcel-pickup).

### Declare the lifelines

The recipient, terminal, service, and register have distinct symbols at
their lifeline headings. [Look up the declaration forms](./diagrams/sequence/syntax.md#declare-participants).

### Send messages and show the service working

The narrow bar on the Pickup lifeline marks the service working during
that span. [See where the example starts and ends the activation](./diagrams/sequence/examples.md#send-messages-and-show-the-service-working).

### Show alternate outcomes

The `alt` frame groups possible paths. An approved code leads to a
recorded collection. An expired code leads to instructions for trying
again. [Read the branches in the source](./diagrams/sequence/examples.md#show-alternate-outcomes).
[OMG UML 2.5.1 Chapter 17](https://www.omg.org/spec/UML/2.5.1/PDF)

## Compile and render

[Inspect the ordered events and two alternative groups](./diagrams/sequence/examples.md#compile-and-render).
Use a [Communication diagram](./communication.md) when the connections
among participants are the focus.

## Check your reading

Does an expired code cause the locker to open before it asks for a new code?

::: details Read the answer
Read the four shared messages, then trace only the **Code expired** branch. That branch requests a new code. The message to open the compartment belongs to the **Code approved** alternative.
:::
