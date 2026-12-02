<script setup>
import figure1 from '../../../docs/previews/communication.png';
import lookupFigure from '../../../docs/previews/communication-lookup.png';
</script>

# Communication diagrams — Examples and use cases

[Overview](../../communication.md) · [Syntax reference](./syntax.md) · **Examples**

- [Show a lookup on the connection between two participants](#show-the-lookup-as-a-connection)
- [Read numbered and conditional messages for a library hold](#trace-a-library-hold)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Show the lookup as a connection

Start with
the lookup request from the [short Sequence example](../../sequence.md#look-up-an-item).
In this JSON, `nodes` names the participants and `edges` lists the
messages. Each `from` and `to` uses a node ID.

<<< ../../../examples/communication-lookup.json

```sh
node dist/cli.js render examples/communication-lookup.json --renderer inkstick --scale 2 --no-metadata -o output/communication-lookup.png
```

<DiagramFigure :src="lookupFigure" :width="600"
  alt="A line labeled 1 lookup connects the Reader actor to the Library component."
  caption="The numbered label ties the lookup request to the connection between Reader and Library." />

In the edge, `from: "Reader"` identifies the sender and `to: "Library"`
identifies the receiver. The `sequence` string supplies the `1` next
to the message label. In the Sequence example, read down the page to
see the message and its reply.

## Trace a library hold

A lending desk receives a new message from a patron and calls the catalog.
In the full JSON, look for the edge whose `from` is `patron`, whose
`to` is `desk`, and whose `sequence` is `1`. That is the first
arrow to read in the picture.

<<< ../../../examples/communication.json

```sh
node dist/cli.js render examples/communication.json --renderer inkstick --scale 2 --no-metadata -o output/communication.png
```

<DiagramFigure :src="figure1"
  alt="A Patron actor sends requestHold to the LendingDesk. The desk checks availability with Catalog, and Catalog sends a guarded recordHold message back."
  caption="Start at message 1 from Patron. Follow the arrows and the nested prefixes between the desk and catalog." />

Follow message `1` from Patron to the desk. Both catalog messages share
the dotted prefix `1.10`, which groups them under request `1`. The
letters `a` and `b` identify concurrent threads at that level.
`[available]` gives the condition on the message back to the desk.
Inkstick displays the authored `sequence` string beside the message label.

In this source each directed path is a message. For an unmarked
collaborator connection, use the `link` edge kind. Use a
[Timing diagram](../../timing.md) when the reader needs to measure how much
time passes.
[OMG UML 2.5.1 §17.9](https://www.omg.org/spec/UML/2.5.1/PDF)
