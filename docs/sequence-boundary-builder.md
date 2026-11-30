# External Sequence messages

Use `incoming(to, label)` and `outgoing(from, label)` for messages
crossing a diagram boundary. Use `found(to, label)` when only the
receiver is known and `lost(from, label)` when only the sender is
known. All four helpers build ordinary canonical Messages.

Inbound endpoints draw on the left by default. Outbound endpoints
draw on the right. Pass `{ side: 'right', short: true }` to attach a
short message on the right. A side choice affects the drawing while
the known sender or receiver keeps its semantic role. Message
options such as `kind`, `id`, `anchor` and `style` still apply.

```sh
node examples/sequence-boundary-builder.mjs > pickup.svg
node examples/sequence-boundary-builder.mjs --model > pickup.json
```

[Parcel pickup builder](../examples/sequence-boundary-builder.mjs) · [OMG UML 2.5.1 §17.4.4.1, Message notation](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Sequence, incoming and outgoing messages](https://plantuml.com/sequence-diagram)
