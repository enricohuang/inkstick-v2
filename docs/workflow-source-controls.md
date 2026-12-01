# Author compact Activity and Flowchart views

## Branches and loops

Use `if` and `elseif` for predicates with named guards, then close the
chain with `endif`. Repeat and while blocks keep their exit captions
with the corresponding flow. A visual `label` and `goto` create a named
jump. The source compiler retains each authored label and its position.

```sh
npm run examples -- source-workflow-conditional-chains source-workflow-condition-views
```

[Conditional chains](workflow-conditional-chains.md) · [Loops](workflow-loops.md) ·
[Named anchors](workflow-anchors.md)

## Actions and notes

Use `:Caption;` for an action and place the stencil suffix after its
terminator. Actions with typed roles retain their own fields. A note
selects the action or scope it annotates and measures its own caption.

```sh
npm run examples -- source-workflow-action-shapes source-colored-workflow-notes
```

[Workflow stencils and notes](workflow-actions.md)

## Containers and swimlanes

Place related actions inside a `partition` or `group`. Use a pipe-delimited
heading to select a swimlane. `skinparam swimlaneWidth same` can equalize
the lane widths after their contents are measured. Lane and partition
ownership remain available in the compiled model.

```sh
npm run examples -- source-arranged-workflow-lanes source-swimlane-width
```

[Nested swimlanes](workflow-nested-swimlanes.md) · [Local containers](workflow-local-containers.md) ·
[PlantUML Activity syntax](https://plantuml.com/activity-diagram-beta) · [UML 2.5.1 §15](https://www.omg.org/spec/UML/2.5.1)
