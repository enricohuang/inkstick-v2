# Agent authoring reference

Use [v1 diagram JSON](../schema/diagram-v1.json) for Class diagrams. Give each
class a stable identifier and use relationship kind names. For Generalization,
set `from` to the specific class and `to` to the general class. Placement uses
`direction` or `layout.direction`. Layout supplies coordinates and shape
markers from the model.

Start with the [Class example](../examples/class.json) and check the
[supported notation](coverage.md).
