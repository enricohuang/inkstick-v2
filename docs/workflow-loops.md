# Compact workflow loops

Use a `while` loop in Activity or Flowchart source when a predicate
chooses whether to enter the body. Supply optional captions on the
true branch and the exit. Without captions, the canonical guards
remain `true` and `false` and the drawing omits those words.

```plantuml
start
while (More packages?) is (continue)
  :Scan the next package;
endwhile (batch complete)
:Close the batch;
stop
```

The body returns to the same decision. `break` leaves the nearest
enclosing loop. When a break and the ordinary exit continue together,
the drawing gives them a shared continuation. A label at the end of
the body can name the return position. The canonical workflow still
connects real vertices.

Run `npm run examples -- source-while-review` for a
[while loop with an early exit](../examples/source-while-review.ink).

## Repeat loops

Use `repeat` to enter a body before testing a predicate. Give the
entry an action with `repeat :Action;`. Close the body with
`repeat while (condition) is (return) not (exit)`. A following
`-> caption` on the same line describes the return flow. The caption
reaches the end of the line, including any semicolons. It uses a
separate field from the return guard. `break` leaves the nearest loop.

Run `npm run examples -- source-repeat-review` for a
[repeat loop with a named entry action and separate return and exit captions](../examples/source-repeat-review.ink).

Use `-[OPTIONS]-> caption` on the repeat closer to paint the return.
Combine options with commas and separate parallel shafts with semicolons.
Keep the options contiguous inside the brackets.
Colors, `dashed`, `dotted`, `bold`, and `hidden` use the shared
[parallel arrow](parallel-arrows.md) model. A separate arrow annotation
on the next line applies to the exit. Run
`npm run examples -- source-painted-repeat-return` for
[a parallel repeat return and a separate exit annotation](../examples/source-painted-repeat-return.ink).

## Backward actions

Put `backward:Action;` directly inside a `while` or `repeat` loop to add
a step on its return path. The step keeps its identity when a later
backward declaration replaces it. Labels before either declaration
resolve to that same step. A repeat return caption and its paint follow
the condition-to-step segment.

Run `npm run examples -- source-backward-action` for a
[replaced return action](../examples/source-backward-action.ink).

## Unconnected decision captions

An explicit `endwhile (exit)` caption stays visible when the diagram
ends at the loop. If a real successor or a jump follows, its guarded
route carries the caption. Run `npm run examples -- source-while-exit-caption`
for an [exit without a successor](../examples/source-while-exit-caption.ink).

Use `outgoingLabel` on a decision to display a caption for a path with
no target. Style it with `outgoingLabelStyle` or a control-flow text rule.
The label occupies measured space outside the decision, follows the
drawing direction, and uses the same text metrics as the diagram.

Run `npm run examples -- workflow-outgoing-label` for a
[decision with a connected route and an unconnected cue](../examples/workflow-outgoing-label.json).

[PlantUML Activity, While loop](https://plantuml.com/activity-diagram-beta#04a96ae1910f3c8a) ·
[PlantUML Activity, Repeat loop](https://plantuml.com/activity-diagram-beta#219cebcef334f265) ·
[OMG UML 2.5.1 §§15.3.3.5–15.3.3.6](https://www.omg.org/spec/UML/2.5.1/PDF)
