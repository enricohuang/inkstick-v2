# Workflow condition views

Set `style.conditionStyle` on a Decision or Merge node to choose its
appearance. Use `inside` for a caption in a hexagon, `inside-diamond`
for a caption in a diamond, or `diamond` for a small diamond with a
caption above and to its right. The default canonical view is a diamond
with its caption inside.

Keep each branch condition on its ControlFlow as `guard`. Its source
and receiver IDs continue to identify the same vertices in every view.
A node link covers both the small diamond and its external caption.

Run `npm run examples -- workflow-condition-view` to render both
drawing styles. Change the canonical `direction` to see where the
arrows receive the measured diamond.
[Inspection condition example](../examples/workflow-condition-view.json) · [PlantUML Activity condition style](https://plantuml.com/activity-diagram-beta#d6bf58f32e2a3e02) · [OMG UML 2.5.1 §15.3.4.3](https://www.omg.org/spec/UML/2.5.1/PDF)
