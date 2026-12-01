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

## Merge lines

Use `style.mergeStyle: "hline"` on a convergence node to draw a thin
line, or `"wire"` to use the flow stroke rules. An inline stroke can
override a wire's rule. Use `"diamond"` to select the ordinary merge
diamond. The line rotates with `direction`, and its optional caption
sits just below it.

Run `npm run examples -- workflow-merge-line` for a three-way reception
with a separately measured caption.
[Merge line example](../examples/workflow-merge-line.json) · [PlantUML Activity condition end style](https://plantuml.com/activity-diagram-beta#27fee13230d4c6de)

## Predicate and merge typography

Use a `node-header` style rule for Decision and Merge captions. Set
`headerTextStyle` on a node to override individual caption properties.
The resolved face and size determine the in-shape caption clearance
or the reserved space beside a diamond or merge line. ControlFlow
guards keep their own edge-caption style.

```sh
npm run examples -- workflow-condition-typography
```

[Styled inspection and convergence](../examples/workflow-condition-typography.json)
· [PlantUML Activity condition style](https://plantuml.com/activity-diagram-beta#d6bf58f32e2a3e02)
· [OMG UML 2.5.1 §15.3.4.3](https://www.omg.org/spec/UML/2.5.1/PDF)

## Compact source settings

In an Activity or Flowchart, set `skinparam conditionStyle diamond`
and `skinparam ConditionEndStyle hline`. The last unqualified
declaration applies across the source. `inside` selects the inset
hexagon, and `InsideDiamond` or `foo1` selects the inset diamond.

Simple conditionals and loop predicates use `conditionStyle`. Simple
`if` closures use `ConditionEndStyle`. Switches and elseif predicates
use their fixed inside view. A horizontal elseif closure uses a flow
wire, and a vertical closure uses its default convergence symbol.

Run `npm run examples -- source-workflow-condition-views`.
[Compact condition example](../examples/source-workflow-condition-views.ink) · [PlantUML Activity condition style](https://plantuml.com/activity-diagram-beta#d6bf58f32e2a3e02) · [Condition end style](https://plantuml.com/activity-diagram-beta#27fee13230d4c6de)

`ActivityDiamondFontColor`, `ActivityDiamondFontName`,
`ActivityDiamondFontSize`, and `ActivityDiamondFontStyle` set modern
Decision and Merge captions. A nested `skinparam activity` block
accepts `DiamondFontColor` and the other `DiamondFont` fields.
Actions and guard labels keep their own text appearance.

```sh
npm run examples -- source-activity-diamond-font
```

[Compact inspection predicate](../examples/source-activity-diamond-font.ink)
· [PlantUML Activity condition style](https://plantuml.com/activity-diagram-beta#d6bf58f32e2a3e02)
· [PlantUML Skinparam](https://plantuml.com/skinparam)

Use `skinparam DefaultFontSize N` for the default heading and flow
caption size in Activity and Flowchart source. The `skinparam default`
block accepts `FontSize` as well. A later `ActivityDiamondFontSize`
can set a different size for predicates and merges.

```sh
npm run examples -- workflow-default-font-size
```

[Default flow size and a separate predicate size](../examples/workflow-default-font-size.ink)
