# Flowcharts — Syntax

[Overview](../../flowchart.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Write short procedures in compact text or specify shapes and flows in canonical JSON. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/flowchart.ink

```sh
node dist/cli.js compile examples/flowchart.ink
```

Find the two `process` nodes between the two terminators, and a
`control-flow` edge labeled `code received`.
[Render the registration procedure](./examples.md#register-a-package).

## Write steps and label a connection

| Task | Compact form | Meaning |
| --- | --- | --- |
| Choose the reader | `diagram flowchart` | Disambiguates this procedure from Activity. |
| Mark endpoints | `start` and `stop` | Start and finish terminators. |
| Add a step | `:Read the barcode;` | A process box. |
| Label the flow to the next step | `-> code received;` | Puts words on the connection. |
| Arrange the drawing across the page | `left to right direction` | Changes placement without changing the procedure. |

## Add a decision and a return path

In JSON, set each `node`'s `id` and `kind`. Use `decision` for a
diamond and `input-output` for the slanted scan shape. Each outgoing
`control-flow` edge from the decision has a `from` and `to` ID.
Its `guard` labels the condition. To retry, set the edge's `to` to the
earlier scan node's ID. [See the runnable retry source](./examples.md#retry-an-unreadable-barcode).

[Compact branch and loop spellings](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-source-controls.md#branches-and-loops)
· [Supported workflow shapes](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-actions.md)
· [PlantUML workflow syntax](https://plantuml.com/activity-diagram-beta)
