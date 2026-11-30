# Graph notes

A note can hold a comment anywhere on a graph sheet. Give it a stable
node ID and a prose label. Set `noteShape` to `folded`, `rectangle`, or
`hexagon`. The folded corner is the default. Labels can use the same
[rich captions](rich-text.md) as other diagram labels.

```js
import { diagram, renderSvg } from '@inkstick/core';

const intake = diagram('class')
  .class('Request', 'Customer request')
  .note('Audit', 'Queue a daily audit.', {
    noteShape: 'rectangle',
    style: { color: '#286247', background: '#e9faf2' },
  });

const svg = await renderSvg(intake);
```

Run `npm run examples -- graph-notes` to render the [JSON example](../examples/graph-notes.json)
in both drawing styles. Use `inkstick render examples/graph-notes.json --format utxt`
to read the captions in a terminal.

UML 2.5.1 §7.2.4 and Figure 7.2 specify the folded-corner Comment symbol.
PlantUML Class documents the rectangular and hexagonal variants under
“More on notes”. [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF),
[PlantUML Class diagrams](https://plantuml.com/class-diagram).

## Annotated elements

An `annotation` edge connects the note to an element using a dashed tether
without arrowheads by default. Connect the same note to several elements by
giving each target its own annotation edge. The graph model keeps the
authored endpoint IDs. The annotation carries prose and presentation.

```js
intake.connect('Audit', 'Request', 'annotation');
```

Run `npm run examples -- graph-note-annotations` for a sheet with
class-to-note and note-to-note tethers. The [JSON example](../examples/graph-note-annotations.json)
keeps the Dispatch-to-Receipt association separate.

In an arranged workflow, an attached note with no parent sits outside the
lane frames. It can name a complete lane, a slice of a shared partition,
an action or a relationship.
[External workflow notes](workflow-nested-swimlanes.md#comments-outside-the-lanes)

## XMI export

A graph note exports as a UML Comment in the drawing XMI carriers.
Component, Package, Deployment, and Use Case exports resolve annotation
tethers to the emitted elements. Class and Object exports retain the
original tethers in their canonical snapshot tags.

Run the [interchange example](../examples/graph-note-xmi.mjs) with
`node examples/graph-note-xmi.mjs --xml star`. It emits two Comments and
a Dependency. Use `argo` for the UML 1.4 carrier.

## State diagrams

StateMachine XMI lists notes as Comments alongside the regions and resolves
each tether to its emitted target. SCXML retains notes and tethers in its
`ink:notes` and `ink:annotations` extension attributes. Both SCXML profiles
produce the same executable states and transitions with or without the notes.

Render both carriers directly from the [dispatch state example](../examples/state-note-interchange.json).

```sh
inkstick render examples/state-note-interchange.json --format xmi -o dispatch.xmi
inkstick render examples/state-note-interchange.json --format scxml -o dispatch.scxml
```

## Compact source

Use `note "Prose" as Alias` for a standalone note with a stable alias.
For multiple lines, write `note as Alias` followed by the caption and
`end note`. A background color or a whole-note hyperlink can follow
the alias. A multiline caption can include words that also serve as
diagram commands.

```plantuml
class Request
note "Retain the printed receipt." as Audit #PaleGreen
note as Window
  Reconcile the queue each morning.
end note
```

Run `npm run examples -- standalone-graph-notes` for the
[complete text example](../examples/standalone-graph-notes.ink).

## Callouts

Set `noteShape: "callout"` and connect the note to a single whole element
with one `annotation` edge. The pointer extends from the note on the side
where the tether leaves it. The tether continues from the pointer tip.

Run `npm run examples -- graph-note-callouts` for the
[callout example](../examples/graph-note-callouts.json).

In compact Class source, connect the alias to an element with `Audit .. Receipt`.
A single connection to a whole element selects a callout. When the note has
several targets, each connection is drawn as a separate annotation tether.

Run `npm run examples -- source-graph-note-tethers` for a [source sheet](../examples/source-graph-note-tethers.ink)
with both forms.

## Positioned attachments

Set `attachment.of` to a node ID or a declared `owner.port` endpoint.
Use `attachment.position` to put the note on the left, right, top, or
bottom. The default is right. The renderer derives the dashed leader
from the attachment. Set `attachment.floating` to keep the position
and omit the leader. The original graph retains its own relationships.

```js
intake.note('Retention', 'Keep one copy.', {
  attachment: { of: 'Request', position: 'left', floating: true },
});
```

Run `npm run examples -- positioned-graph-notes` for a
[port attachment and floating note](../examples/positioned-graph-notes.json).

Positioned notes can share a State Region with their targets. The
side hint reserves room inside that Region while retaining the State
and Transition identities. Run `npm run examples -- state-region-notes`
for the [two-region dispatch service](../examples/state-region-notes.json).

An attached callout can point across the side gap to an ordinary node in
its scope. A callout to a port or across scopes uses a short pointer and
a routed leader to the exact target.

Run `npm run examples -- local-note-callouts` to see
[one direct callout and one port callout](../examples/local-note-callouts.json).

A note can share an Activity or Flowchart lane with its target. Set its
`parent` to that lane and its `attachment.of` to the target node. The
note uses the same rank and keeps the authored placement side.
Run `npm run examples -- swimlane-attached-notes` for the
[parcel intake example](../examples/swimlane-attached-notes.json).

Compact source accepts `note left of Request: Check the sender's details.`
for a positioned annotation. A side without an explicit target uses the
last referenced element. Put longer content on following lines and end
the note with `end note`. Run `npm run examples -- source-positioned-graph-notes`
for the [parcel handoff source](../examples/source-positioned-graph-notes.ink).

## Member notes

Set `attachment.member` to a member name or signature fragment and
choose `left` or `right`. For overloaded methods, include the parameters
to select the intended row. Matching is case-sensitive and uses the first
matching row as written. If that row is hidden, the note is omitted from
the drawing. The original Comment attachment stays in the model.

Run `npm run examples -- member-note-receptions` for
[field and overload annotations](../examples/member-note-receptions.json).
[PlantUML Class, “Note on field or method”](https://plantuml.com/class-diagram).

In compact source, put the member after a bare alias and two colons.
Quote a signature containing spaces and use a multiline note body.
Quote a complete qualified identity when the note should attach to
that element's box. Run `npm run examples -- source-member-note-targets`
for the [compact field and overload example](../examples/source-member-note-targets.ink).

## Relationship notes

Give the relationship a stable `id`, then reference it with
`attachment.edge`. Distinct IDs select the intended relationship when
the written endpoints are the same. The annotation leader attaches to
that routed relationship and the relationship retains its original ends.

```js
intake.connect('Request', 'Log', 'dependency', { id: 'checksLog' });
intake.note('LogReview', 'Review the original entry.', {
  attachment: { edge: 'checksLog', position: 'top' },
});
```

Run `npm run examples -- relationship-notes` for the
[JSON example](../examples/relationship-notes.json).
[PlantUML Class diagrams, “Note on links”](https://plantuml.com/class-diagram).

In compact source, place `note on link: Verify the signature.` after a
relationship. Use `note top on link` or another side to choose placement.
Several notes after the same relationship share its identity.

Run `npm run examples -- source-relationship-notes` for the
[complete compact example](../examples/source-relationship-notes.ink).
