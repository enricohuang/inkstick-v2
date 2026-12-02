# Sequence diagrams — Syntax

[Overview](../../sequence.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact arrow text for the conversation. Canonical JSON represents
the same participants and events. Compile this input from the root of
the [built checkout](../../quickstart.md).

<<< ../../../examples/sequence.ink

```sh
node dist/cli.js compile examples/sequence.ink
```

In `events`, the lookup goes from `Reader` to `Library` with kind
`sync`. The second event reverses the ends and has kind `reply`.
[Render the exchange](./examples.md#look-up-an-item).

## Declare participants

Use `participant` for an ordinary heading. The parcel pickup example
uses `actor`, `boundary`, `control`, and `database` to choose
distinct symbols. Use one ID per participant. In
`boundary "Locker terminal" as Locker`, `Locker` is the ID you use on
the arrows. Declaration order sets the left-to-right order in this example.

## Send calls and replies

| Task | Source from the examples | Compiled meaning |
| --- | --- | --- |
| Send a call | `Reader -> Library: lookup` | A synchronous message from Reader to Library. |
| Return a result | `Library --> Reader: found` | A reply from Library to Reader. |
| Number message captions | `autonumber` | Numbering is enabled. Message direction still comes from the two IDs. |
| Show a span of work on Pickup | `activate Pickup` and `deactivate Pickup` | Activation and deactivation events on `Pickup`. |

[Message arrows, captions and numbering](https://github.com/enricohuang/inkstick-v2/blob/main/docs/sequence-message-source.md)
· [Lifelines, notes and pages](https://github.com/enricohuang/inkstick-v2/blob/main/docs/sequence-source-views.md)

## Group messages under a condition

`alt Code approved` opens a group of alternative outcomes.
`else Code expired` starts another branch. `end` closes the frame.
A branch label describes the condition for taking it. A loop such as
`loop While retries remain` groups the repeated messages and takes its
own `end`. Nest it inside one alternative to give it that scope.
[See the complete nested source](./examples.md#retry-only-in-the-retry-branch).

Compiled JSON keeps the top-level event order and records each branch
as an operand with its condition and ordered events. It keeps the
nested loop under the appropriate operand.
[OMG UML 2.5.1 §§17.6.3–17.6.4](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Sequence syntax](https://plantuml.com/sequence-diagram)
