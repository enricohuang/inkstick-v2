# Model a parcel pickup

Use a Sequence diagram when the order of messages matters. This example
follows a recipient, a locker terminal, a pickup service, and a parcel
register. A code check can approve collection or ask the recipient to retry.
[Full example source](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-parcel-pickup.ink)

## Declare the lifelines

Declare participants in left-to-right order. A quoted caption can include
spaces. Use its alias in message statements.

```text
actor Recipient
boundary "Locker terminal" as Locker
control "Pickup service" as Pickup
database "Parcel register" as Register
```

The keywords select different participant symbols. For plain rectangular
heads, use `participant`.

## Send messages and show the service working

A solid `->` arrow shows a call. A dashed `-->` arrow shows a reply.
`autonumber` adds message numbers. Use `activate` and `deactivate`
to mark the span of work on a lifeline.

```text
autonumber
Recipient -> Locker: Scan pickup code
Locker -> Pickup: Verify code
activate Pickup
Pickup -> Register: Find parcel and code status
Register --> Pickup: Parcel and status
```

## Show alternate outcomes

`alt`, `else`, and `end` enclose the alternatives in a single frame. The
captions label their guards. The approved path records collection and opens
the compartment. The expired-code path requests a replacement code.

```text
alt Code approved
  Pickup -> Register: Record collection
  Register --> Pickup: Collection recorded
  Pickup --> Locker: Open compartment
  Locker --> Recipient: Collect parcel
else Code expired
  Pickup --> Locker: Request a new code
  Locker --> Recipient: Show retry instructions
end
deactivate Pickup
```

## Compile and render

```sh
node dist/cli.js compile examples/sequence-parcel-pickup.ink -o output/pickup.json
node dist/cli.js render output/pickup.json --renderer excalidraw -o output/pickup.svg
```

<img class="handbook-diagram" src="../docs/previews/sequence-parcel-pickup.png" alt="Parcel pickup diagram with four lifelines, a pickup service activation, and numbered messages in approved and expired-code branches" width="690" height="926">

Try a [nested loop](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-branches.ink),
[interaction references across pages](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-references.ink),
or [messages across a diagram boundary](https://github.com/enricohuang/inkstick-v2/blob/main/examples/sequence-boundaries.ink).
See the [coverage guide](./coverage.md) to choose related diagram types.
