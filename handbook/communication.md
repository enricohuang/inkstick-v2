<script setup>
import lookup from '../docs/previews/communication-lookup.png';
import hold from '../docs/previews/communication.png';
</script>

# Communication diagrams

Which people and software parts exchange messages? A Communication
diagram puts those collaborators on the page and places messages on
the paths between them. Read each arrowhead to find the recipient and
each numbered prefix to see where the message fits in the exchange.

**Overview** · [Syntax reference](./diagrams/communication/syntax.md) · [Examples and use cases](./diagrams/communication/examples.md)

## Show the lookup as a connection

Start at Reader and follow the arrow labeled **1 lookup**. It points
to Library, which receives that message. Its prefix identifies the
message's place in the exchange.

<DiagramFigure :src="lookup" :width="600"
  alt="The Reader actor sends a lookup to the Library component. The arrow has a prefix of 1."
  caption="Message 1 travels from Reader to Library along their connection." />

[Run the lookup example](./diagrams/communication/examples.md#show-the-lookup-as-a-connection).

## Trace a library hold

Find message `1` from Patron to LendingDesk. The two arrows between the
desk and Catalog have a shared dotted prefix, `1.10`. The suffixes
`a` and `b` distinguish concurrent threads. The condition
`[available]` belongs to the message returning to the desk.

<DiagramFigure :src="hold"
  alt="Patron requests a hold at LendingDesk. Two arrows between LendingDesk and Catalog show an availability check and an available-guarded record hold."
  caption="Follow the arrows and sequence expressions. Their locations help show who is connected." />

The numbers carry the sequence information here. For a conversation
read from top to bottom, see [Sequence diagrams](./sequence.md).
[Run the complete library hold example](./diagrams/communication/examples.md#trace-a-library-hold).
[OMG UML 2.5.1 §17.9](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

Who receives the message labeled 1.10b[available]?

::: details Read the answer
Start at Catalog and follow the arrowhead to LendingDesk. The bracketed condition applies to that message. The shared dotted prefix places it within the hold request.
:::
