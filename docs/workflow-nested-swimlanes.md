# Nested workflow containers in arranged lanes

List the ordered lanes in `swimlanes`. Each listed ID identifies a root
`swimlane` node. Give nested groups, local partitions and their actions a
`parent` under one listed lane. The lane layout places each top-level cell
with the space needed by its descendants, including captions and local routes.

Connect real child actions by ID, even when they live under a local boundary.
The following example sends the verified seal from a nested inspection group
to the Records lane and keeps its outgoing ControlFlow on the action.

Run `npm run examples -- workflow-nested-swimlanes` for the
[complete arranged example](../examples/workflow-nested-swimlanes.json).
Set `direction` to `right` for horizontal lanes.

## Compact Activity and Flowchart lanes

Write `|receiving| Receiving desk` to declare and select a lane. Select
`|receiving|` again to reuse the same lane and its caption. Put the first
lane before workflow instructions. Each action belongs to its selected
lane, and ControlFlows can pass between lanes.

Use `|#LightBlue|security| Security desk` for a solid background or
`|#red|blue|security| Security desk` for a horizontal gradient. One
compact lane uses the virtual frame policy described below.

Run `npm run examples -- source-arranged-workflow-lanes` for the
[compact lane handoff](../examples/source-arranged-workflow-lanes.ink).

## Frame a lane only alongside another lane

Set `layoutOptions.swimlaneFrames` to `multiple` to show frames when
at least two lanes are arranged. The sole lane keeps its ID and parent
relationships, and the body uses ordinary workflow geometry. The default
and `always` display a frame around a single lane.

Run `npm run examples -- workflow-single-swimlane` for the
[single-lane example](../examples/workflow-single-swimlane.json).
[PlantUML Activity swimlanes](https://plantuml.com/activity-diagram-beta#dadd115c61036c7a)

## Lane paint

Set `style.background` on a lane to a color or a two-stop gradient.
Use `style.fill` for solid or seeded pattern ink. Paint preserves its
lane's measured dimensions and the existing ControlFlow directions.

Run `npm run examples -- workflow-swimlane-paint` for the
[painted lanes example](../examples/workflow-swimlane-paint.json).

## Lane sizes

Set `layoutOptions.swimlaneWidth` to `"same"` to use the widest measured
lane across the arrangement. A nonnegative number is a minimum cross
size. It applies to column width for down and up layouts and row height
for left and right layouts. Children and captions can require more room.
A virtual single lane uses the ordinary workflow body size.

Run `npm run examples -- workflow-swimlane-sizing` for the
[equal lanes example](../examples/workflow-swimlane-sizing.json).
Compact source accepts `skinparam swimlaneWidth same`, a positive integer,
or a `Width` entry in a `skinparam swimlane` block. The last global
setting controls the diagram. Zero and unrecognized values restore
automatic sizing.

Run `npm run examples -- source-swimlane-width` for the
[compact equal-width example](../examples/source-swimlane-width.ink).
[PlantUML lane width guidance](https://forum.plantuml.net/5201/please-provide-a-skinparam-to-set-the-swimlanes-width)

## Wrapped lane headings

`skinparam swimlaneWrapTitleWidth 130` wraps arranged lane headings
using the selected font. `WrapTitleWidth` also works in a named
`skinparam swimlane` block. The width leaves actions and nested
partition labels to their own styles. Use zero to keep authored line
breaks only. For a canonical individual heading, set
`headerTextStyle.wrapWidth` on the lane node.

Run `npm run examples -- source-swimlane-heading-wrap` for the
[compact heading wrap example](../examples/source-swimlane-heading-wrap.ink).

## Lane and partition typography

Use the `SwimlaneTitleFont` family for arranged lane captions and the
`PartitionFont` family for local workflow boundaries. Both accept
`Name`, `Size`, `Style`, and `Color` suffixes. The block forms use
`TitleFontSize` in `skinparam swimlane` and `FontSize` in
`skinparam partition`. Canonical styles use `target: "node-header"` and
`workflowScope: "lane"` or `workflowScope: "partition"`. The resolved
font determines both caption size and layout clearance.

```sh
npm run examples -- workflow-boundary-fonts
```

[Seal inspection with independent headings](../examples/workflow-boundary-fonts.ink)
· [PlantUML Activity swimlanes and partitions](https://plantuml.com/activity-diagram-beta)
· [PlantUML Skinparam](https://plantuml.com/skinparam)

## Partition group identity

Use `partitionGroups` to give lane-local slices a shared identity.
Set each slice’s `partitionGroup` to that ID. Set its `parent` to the
actual lane, or to the parent group’s slice in that same lane. A group
has at most one slice per lane. Flows still connect the action and
control node IDs inside the slices.

The builder uses `.partitionGroup(id, parent)` for the logical group.
Use `.group(id, label, body, { partitionGroup: idOfGroup })` for each
physical slice and `within` to select its real owner.

Each shared band reserves a common flow span for its local frames.
Its child flows share ranks inside that band. In a column layout, the
slices share top and bottom boundaries. In a row layout they share
left and right boundaries. Cross-lane flows still attach to their
actual child nodes.

Run `npm run examples -- workflow-partition-groups` for the
[shared inspection example](../examples/workflow-partition-groups.json).

### Select another lane inside a partition

Switch lanes with `|alias|` inside an open `partition` or `group` to
create a shared band. Each lane that contains an instruction gets its
own slice. Selecting an earlier lane reuses its slice. Nested groups
keep both their logical parents and their local containment.

Run `npm run examples -- source-spanning-workflow-partitions` for the
[compact shared inspection](../examples/source-spanning-workflow-partitions.ink).

[OMG UML 2.5.1 §§15.6.3.1 and 15.6.4.1 ActivityPartition and nested lane notation](https://www.omg.org/spec/UML/2.5.1/PDF)

## Comments outside the lanes

Omit `parent` on a note with an `attachment` to place it outside the
arranged workflow. Use `attachment.of` with a lane ID to annotate that
lane. Use the ID of any slice to annotate its logical partition. The
leader reaches the exposed slice on the requested side. An external
note can also name an action or name a relationship with `attachment.edge`.

Use `position` to choose a side, or `floating: true` to hide the
leader. The example combines a folded lane note, a callout for a shared
partition and a note on the handoff. Run
`npm run examples -- workflow-external-notes`.
[External workflow notes](../examples/workflow-external-notes.json) · [OMG UML 2.5.1 §§7.2.4, 7.8.2.5 and 15.6.4.1](https://www.omg.org/spec/UML/2.5.1/PDF)

## Comments owned by another lane or partition

Set the note's `parent` to the lane or local partition that owns the
comment. Give its `attachment` the independent action, note, scope or
relationship it describes. A standalone note shares its receiver's
rank when that rank is available in the arranged view. A note inside
a nested container keeps the container's placement.

A standalone named note with explicit annotation edges uses the first
available receiver for its rank. Every leader keeps its own direction
and receiver.

Run `npm run examples -- workflow-owned-notes` for a note owned by
the archive partition that describes work performed in intake.
[Owned workflow notes](../examples/workflow-owned-notes.json)

## Notes in compact Activity and Flowchart

Put `note left: Caption` or `note right: Caption` after an instruction
to annotate it. A multiline note starts with `note left` or `note right`
and ends with `end note`. Use `floating note` for a body without a
leader. Note lines can contain prose that looks like diagram commands.

After a lane switch or a closing partition brace, a positioned note
still follows the preceding instruction and its owning slice. Use a
side-free note immediately inside a new container for a standalone
comment there.

Run `npm run examples -- source-workflow-notes`.
[Compact notes in a shared partition](../examples/source-workflow-notes.ink) · [PlantUML Activity notes](https://plantuml.com/activity-diagram-beta#f4c6f851b00d5518)

### Colored note headers

For an inline note, put paint before the presentation qualifier.
For a multiline note, put paint after it. The following forms
give the note a light blue background and a navy outline.

```plantuml
note right #lightblue;line:navy <<review>>: Keep the receipt.
note right <<review>> #lightblue;line:navy
  Keep the receipt.
end note
```

Use `back:`, `line:` and `text:` for their respective colors.
The first `<<qualifier>>` becomes a presentation class.
Run `npm run examples -- source-colored-workflow-notes`.
[Colored note source](../examples/source-colored-workflow-notes.ink) · [PlantUML Activity notes](https://plantuml.com/activity-diagram-beta#f4c6f851b00d5518)

### Reuse a note style

Put note-specific paint and typography in a `note` stylesheet role.
A nested `.audit` rule selects notes whose first qualifier is
`<<audit>>`. Inline paint overrides its matching property. Other
properties, including the measured `MaximumWidth`, keep the role's
settings. In JSON and builders, use a `note` style rule and select
a presentation class with `styleClass`.

Run `npm run examples -- source-workflow-note-style`.
[Reusable note style example](../examples/source-workflow-note-style.ink) · [PlantUML style scopes](https://plantuml.com/style-evolution#7cd6128ffaad52c3)
## Style lanes and local partitions

Use `selector.workflowScope: 'lane'` for an arranged lane and
`selector.workflowScope: 'partition'` for a local group or partition.
An arranged lane is listed in `swimlanes`. A local partition can use
the same `swimlane` node kind inside that lane. Select `node` for
boundary paint or `node-header` for heading typography. Inline values
remain available for a single boundary.

```sh
npm run examples -- workflow-boundary-selectors
```

[Styled delivery lanes](../examples/workflow-boundary-selectors.json) · [PlantUML Activity group and lane syntax](https://plantuml.com/activity-diagram-beta) · [OMG UML 2.5.1 §§15.6.3.1 and 15.6.4.1](https://www.omg.org/spec/UML/2.5.1/PDF)
