# Communication diagrams — JSON reference

[Overview](../../communication.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use canonical JSON with `type: "communication"`. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/communication-lookup.json

```sh
node dist/cli.js compile examples/communication-lookup.json
```

Check that message `1` connects Reader to Library.
[Render the lookup](./examples.md#show-the-lookup-as-a-connection).

## Name collaborators and their connections

Give each participant a distinct ID in `nodes`. Choose `actor`,
`object`, or `component` for its drawing. Set the displayed name
with `label`. In `edges`, put the connecting IDs in `from` and `to`.
A `link` shows a connection. A `message` shows a directed exchange
with `from` as the sender and `to` as the receiver.

## Number messages and express conditions

| Task | JSON form | Meaning |
| --- | --- | --- |
| Name a message | `"label": "lookup"` | The text of the message, such as an operation or a short description. |
| Identify its place in the sequence | `"sequence": "1"` | The prefix next to the message. |
| Describe a nested or concurrent message | `"sequence": "1.10a"` | The dotted prefix groups the message. The letter selects its concurrent thread. |
| Add a condition to the sequence expression | `"sequence": "1.10b[available]"` | The condition appears within the label prefix. |

The renderer displays the sequence expression you supply. Use the
[hold request example](./examples.md#trace-a-library-hold) to see both
threads at once. [Communication model guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/agent-reference.md#communication)
· [OMG UML 2.5.1 §17.9](https://www.omg.org/spec/UML/2.5.1/PDF)
