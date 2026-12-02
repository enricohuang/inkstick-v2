# Profile diagrams — JSON reference

[Overview](../../profile.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use canonical JSON with `type: "profile"` to draw Profile definitions. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/profile.json

```sh
node dist/cli.js compile examples/profile.json
```

Look for the `extension` edges from `audit` to the two eligible
metaclasses. [Render the audit vocabulary](./examples.md#define-an-audit-vocabulary).

## Declare stereotypes and their targets

| Task | JSON form | Rule |
| --- | --- | --- |
| Define a label | Node with `kind: "stereotype"` | Give it a stable `id` and a visible `label`. |
| Show what kind of UML element may carry it | Node with `kind: "metaclass"` | The label names the UML kind, such as `Class` or `Artifact`. |
| Show information the stereotype adds | `attributes: ["owner: String"]` | The drawing displays the attribute in the stereotype box. |
| Show a rule about that information | `constraints: ["owner is specified"]` | The drawing displays the rule beneath the members. |

## Connect labels to kinds of element

Set `from` to the stereotype ID, `to` to the metaclass ID, and
`kind` to `extension`. For a more specific stereotype, use
`generalization` from the specific stereotype to the general one.
Both endpoints are IDs of declared nodes.

The drawing represents the available Extension roles. Use the native
Profile API to define typed tag values or apply a stereotype to a
concrete element. Select one compatible base Property per instance.
[Native Profile declarations](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md#native-profile-declarations)
· [OMG UML 2.5.1 §§12.3.4 and 12.4.9.5](https://www.omg.org/spec/UML/2.5.1/PDF)
