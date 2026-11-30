# Classic Activity source

Use the classic Activity arrow dialect to connect named actions.
Each line supplies a transition. A leading arrow continues from
the previous receiver. `(*)` as a sender selects the shared initial
vertex. As a receiver it selects the shared final vertex. `(*top)`
is also accepted for the initial vertex.

```plantuml
(*) --> "Locate the shipment" as locate
locate -->[record found] "Review the receipt" as review
review --> (*)
```

Write `"Caption" as alias` to assign an identity independently of its
caption. An action without an alias uses its caption as its source
identity. Bracketed arrow prose becomes an edge label. Use a short
`->` or a named direction such as `-right->` to place the same
directed transition along a different axis.

The dialect defaults to UML 2.5.1. Add `uml 1.4` or `uml 1.5` to select
the registered legacy activity policy explicitly. An explicit
`diagram flowchart` uses Flowchart nodes and the same source syntax.

Run `npm run examples -- source-legacy-workflow`.
[Named shipment workflow](../examples/source-legacy-workflow.ink) · [PlantUML legacy Activity simple actions](https://plantuml.com/activity-diagram-legacy#caf5d1bdc45131ae) · [Arrow labels](https://plantuml.com/activity-diagram-legacy#f04310689c151364) · [Arrow directions](https://plantuml.com/activity-diagram-legacy#4c639519b740f443)

## Literal endpoint names

Aliases can contain Unicode letters and numbers, underscores and dots.
An alias such as `records.archive` is one identity. A canonical-safe
ASCII alias supplies the node ID. Other aliases use an allocated ID
and one `qualifiedName` segment, such as `["审核"]`.

Use quotes for sender captions containing spaces or punctuation.
A dotted name starting with the reserved `note` or `partition` command
can also be written as a quoted sender. The accepted ASCII underscore
alias extension carries a source warning.

Run `npm run examples -- source-legacy-endpoint-names`.
[Bilingual endpoint example](../examples/source-legacy-endpoint-names.ink) · [PlantUML 1.2026.8 source dialect](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)

## Named synchronization

A code inside at least two equals signs on each side identifies a
synchronization bar, for example `===ready===`. Write the same code
on every arrow that meets the bar. Each bar has its own identity,
even when an action uses the same caption. Only the bar appears in
the diagram.

The shipment example uses a launch bar to fan out to two actions
and a ready bar to join those paths before the next action.

Run `npm run examples -- source-legacy-synchronization`.
[Parallel shipment checks](../examples/source-legacy-synchronization.ink) · [PlantUML legacy Activity synchronization](https://plantuml.com/activity-diagram-legacy#454c65346b592d2a) · [OMG UML 2.5.1 §15.3.4.2, Control Nodes](https://www.omg.org/spec/UML/2.5.1/PDF)

## Decision branches

Write `if "Condition" then` as an arrow receiver or on its own line.
Every `else` starts a path at that decision. An `endif` or `end if`
closes the innermost branch and retains the last receiver. To share a
continuation, give the next action a name and connect to it from each arm.

An anonymous decision has its own ID even when its caption repeats.
Use `if "Condition" as check then` for a reusable decision name.
A bare condition is display text, including punctuation and words such
as `as`. The `then` delimiter can be omitted when the caption ends
the line. Bracketed captions appear on the authored transitions.

Run `npm run examples -- source-legacy-branches`.
[Shipment review branches](../examples/source-legacy-branches.ink) · [PlantUML legacy Activity branches](https://plantuml.com/activity-diagram-legacy#dfc7e74a2707af63) · [More on branches](https://plantuml.com/activity-diagram-legacy#1f752f140f1c0406)

A named sender can also open a test directly, as in
`audit if "Does the manifest match?" then`. The compiler marks this form
with a portability warning. An explicit arrow from the named sender
expresses the same flow. Put `else` and a nested `if` on separate lines
to connect the decisions. The classic same-line `else if` creates an
action named `else` and raises a warning.

The SDK's successful `compileText` result exposes
`sourceActivityDialect: 'legacy'` for this syntax or `'modern'` for
compact Activity. Both dialects return the same canonical model type.

Run `npm run examples -- source-legacy-named-tests`.
[Named audit test](../examples/source-legacy-named-tests.ink) · [PlantUML 1.2026.8 source dialect](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)

## Lexical partitions

Open a scope with `partition "Intake desk" {` and close it with `}`.
Nested scopes carry ownership. A partition reopened under the same
parent reuses its first frame. An explicit color on the new header
updates that frame's fill.

Name an action or synchronization bar to connect to it from another
partition. The endpoint keeps its first owner and the transition
connects the written endpoints across frames. Use classic arrows inside
these scopes. The compact Activity `|Lane|` syntax supplies aligned
swimlanes.

Run `npm run examples -- source-legacy-partitions`.
[Parcel-return partitions](../examples/source-legacy-partitions.ink) · [PlantUML legacy Activity partition](https://plantuml.com/activity-diagram-legacy#3349300356cb3141) · [OMG UML 2.5.1 §15.6.4.1, ActivityPartitions](https://www.omg.org/spec/UML/2.5.1/PDF)

## Attached notes

Use `note left`, `note right`, `note top` or `note bottom`.
Put an inline caption after a colon or write the body on subsequent
physical rows and close with `end note`. An optional color between
the side and the caption or body applies to the note.

Each note attaches to the current endpoint. A note before the first
transition attaches to the shared initial vertex. A note after a final
receiver attaches there. The next leading arrow still uses the same
receiver. A partition containing the note supplies its owner.

Run `npm run examples -- source-legacy-notes`.
[Parcel inspection comments](../examples/source-legacy-notes.ink) · [PlantUML legacy Activity notes](https://plantuml.com/activity-diagram-legacy#f4c6f851b00d5518) · [OMG UML 2.5.1 §7.2.3.2, Comments](https://www.omg.org/spec/UML/2.5.1/PDF)

## Physical quoted captions

A double-quoted action or condition can span several source rows. Put the
closing quote before the alias or `then`, if present. Each physical
line break stays in the caption. The indentation used to align the
opening statement is shared with its continuation rows. Extra indentation
is caption text. Use `&quot;` for a visible quote inside a caption. When
sharing a multiline decision with PlantUML 1.2026.8, write a literal
`\n` inside a condition on one source row.

Run `npm run examples -- source-legacy-quoted-bodies`.
[Bilingual handoff captions](../examples/source-legacy-quoted-bodies.ink) · [PlantUML legacy Activity long action description](https://plantuml.com/activity-diagram-legacy#210baebc58d1cd3b)

## Arrow styles

Write a bracketed style before the arrow head, as in
`-[#LightBlue,dashed]->[seal intact]`. Brackets after the head
hold the transition caption. Use CSS color names and hex, a line
option such as `dotted` or `plain`, an integer `thickness=3`,
or `hidden`. A dot in the shaft supplies the default dotted pen.

Use `norank` to give layout permission to place the endpoints
independently. Written directions set placement while preserving
the semantic sender and receiver. Use one style block per arrow.

Run `npm run examples -- source-legacy-arrow-styles`.
[Styled dispatch transitions](../examples/source-legacy-arrow-styles.ink) · [PlantUML arrow labels](https://plantuml.com/activity-diagram-legacy#f04310689c151364) · [Bracketed arrow styles](https://plantuml.com/deployment-diagram) · [Layout options](https://plantuml.com/layout-engines)

## Action decorations

After a quoted action caption, put its alias first, then a stereotype
or background color. For example, write
`"Check the seal" as seal <<inspection>> #LightBlue`. The stereotype
is available to view selectors and hidden from the action caption.

A repeated endpoint keeps its original caption and partition
owner. An explicitly written background or stereotype updates
the action's appearance on that shared endpoint. In bare receiver
text, a final background or angle group can carry metadata.
Use quotes when the caption should include those characters literally.

Run `npm run examples -- source-legacy-action-decorations`.
[Receipt inspection colors](../examples/source-legacy-action-decorations.ink) · [PlantUML 1.2026.8 source dialect](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8) · [PlantUML color notation](https://plantuml.com/color)

## Action shapes

Use `skinparam activityShape octagon` for eight-sided action boxes,
or `roundBox` for the regular rounded action. Select a specific
stereotype with `skinparam activityShape<<approval>> roundBox`.
The same property can be written as `Shape` inside a multiline
`skinparam activity {` block.

The final value for a qualifier applies to the action's final
stereotype. Specific qualifiers take precedence over the global
default. Place the declarations anywhere on the classic page.
Canonical JSON and builders use `activityShape: 'octagon'` on an
action. Compact colon actions use their own stencil syntax.

Run `npm run examples -- source-legacy-action-shapes`.
[Authorization action shapes](../examples/source-legacy-action-shapes.ink) · [PlantUML legacy Activity octagon](https://plantuml.com/activity-diagram-legacy#41b2bdc86f9ecccb) · [PlantUML skinparam blocks](https://plantuml.com/skinparam)

## Terminal paints

`skinparam ActivityStartColor LightBlue` sets the initial node's fill.
`skinparam ActivityEndColor SeaGreen` sets the final node's outline.
The same unqualified properties can appear as `StartColor` and
`EndColor` inside a multiline `skinparam activity {` block.

Classic and compact Activity source lower these properties into
ordered node style rules. Colors affect the symbols independently
of their control-flow endpoints. Flowchart terminators have their
own canonical presentation.

Run `npm run examples -- source-workflow-terminal-paints`.
[Dispatch receipt terminal paints](../examples/source-workflow-terminal-paints.ink) · [PlantUML legacy Activity skinparam](https://plantuml.com/activity-diagram-legacy#7aa53dbdfc2137bf) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)

## Bar paint

`skinparam ActivityBarColor LightBlue` sets the fill of synchronization
bars. The property can also appear as `BarColor` inside a multiline
`skinparam activity {` block. Named colors, hex values and two-stop
gradients use the shared paint rules.

The same setting paints fork and join bars in compact Activity
and State. Compact Activity uses a matching one-unit outline.
Classic Activity and State bars use the selected fill. Their
control-flow endpoints and bar identities stay the same.

In a CSS block, use the `activityBar` role for the whole family.
In State, use `fork` and `join` to give each kind its own
`BackgroundColor`. PlantUML 1.2026.8 applies these State bar colors in bare CSS roles.
Inkstick also accepts a `stateDiagram` scope. The
[State bar example](../examples/source-compact-bar-css.ink) runs with `npm run examples -- source-compact-bar-css`.

Run `npm run examples -- source-workflow-bar-paints`.
[Painted delivery synchronization](../examples/source-workflow-bar-paints.ink) · [PlantUML classic synchronization](https://plantuml.com/activity-diagram-legacy#454c65346b592d2a) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)
