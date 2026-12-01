# Relationship box attachments

Run `npm run examples -- association-box`. The example attaches an
inspection record to the relationship between a parcel and its scan.

In a Class or Object view, use `associationAttachment: { node: 'Record' }`
on the relationship. The node must be a declared box. The tether starts
on the measured relationship path and ends on the box border. Both
relationship endpoints and the box's own kind stay intact. A builder
accepts the same object in the final `connect()` argument.

Set `associationAttachment.label` to caption the tether and
`associationAttachment.style` to choose its stroke or text appearance.
The `association-attachment` style role supplies shared defaults, and
inline fields take precedence. Both renderers measure the caption near
its tether and give it clearance from neighboring boxes and labels.
Run `npm run examples -- association-tether-paint` to see a captioned
tether with its own dash pattern and text color.

Use `associationAttachment.navigation` to select a source, target or
two-ended arrow. `associationAttachment.endNotation` selects a named
symbol and takes precedence on that end. The tether's source is its
contact with the primary relationship. The target is the attached box.
Run `npm run examples -- association-tether-ends` for a tether with a
cross at the relationship contact and a triangle at the box border.

Use `associationAttachment.interfaces` to put provided or required
interface symbols in the tether's `source`, `middle`, or `target` slot.
The route leaves room for each glyph. Set `fills` to color a provided
ball independently of the connector. Run `npm run examples --
association-tether-interfaces` to see the three slots on one tether.

[Interface glyph example](../examples/association-tether-interfaces.json) · [OMG UML 2.5.1 §§10.4.4 and 11.2.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Use `associationClass` to declare the formal UML association-class view.
If a relationship has both fields, the two references must identify the
same box. Removing an attached presentation box leaves the underlying
relationship available. Drawing XMI retains the attachment as passive
metadata, and the Class HTML catalog includes the attached box in the
relationship's references.

Separate a slash caption ending in a hyphen from its box with a space,
as in `(Inspection, Dispatch) .. /handoff- Record`. The tether displays
the text after `:`. To keep a slash and hyphen in the box name, quote the
whole name, as in `(Intake, Inspection) .. "/trail-"`.
Run `npm run examples -- association-tuple-slash-boxes`.
[Runnable slash caption example](../examples/association-tuple-slash-boxes.ink) · [PlantUML Class, Association classes and Role label to associations](https://plantuml.com/class-diagram)

In a compact tether such as `..r0Box`, `0` places a provided interface
mark beside `Box`. The direction hint is accepted with a warning, and
the graph provider places the box. A left mark already on the tether
can make the joined zero part of the target name. Add a space before
the box to keep both endpoint marks.
Run `npm run examples -- association-tuple-joined-marks`.
[Runnable joined marks](../examples/association-tuple-joined-marks.ink) · [PlantUML Deployment, Type of '0' arrow](https://plantuml.com/deployment-diagram)

Set `associationAttachment.rankConstraint` to `false` when the box
already has a position in the surrounding layout. The renderer ranks the
primary relationship as usual and routes the tether after measuring its
contact. Run `npm run examples -- association-tether-rank` to see a
tether between two packages.

[Independent rank example](../examples/association-tether-rank.json) · [PlantUML Layout Engines and Options, norank](https://plantuml.com/layout-engines)

Set `associationAttachment.layout.direction` to place the attached box
relative to the relationship's endpoints. Separate packages move as
measured units. Larger `length` values reserve more space, and an
explicit `strong` priority takes precedence over a conflicting
`normal` hint. The tether meets the same measured relationship path.
When `rankConstraint` is false, the renderer ignores these placement
hints. Run `npm run examples -- association-tether-layout` to put the
archive package left of the intake package.

[Directional attachment example](../examples/association-tether-layout.json)

In compact Class or Object source, declare both endpoints, then write
`(Sender, Receiver) .. Box` with a space before the tether. An optional
colon caption labels the tether. Use dots for dashed ink or hyphens for
solid ink. The tuple selects the latest preceding relationship between
its endpoints and preserves its written direction. If there is no
preceding relationship, it creates one. A compatible attached Class in
the same scope becomes a formal AssociationClass. An attached Object
keeps its instance identity.

Run `npm run examples -- association-tuple-source` for the compact Class
example. [Association tuple source](../examples/association-tuple-source.ink)

Write `<..` for navigation back toward the relationship, `..|>` for a
triangle at the box, or `0.(0).(` for interface glyphs at all three
slots. Run `npm run examples -- association-tuple-markers`.

[Tether glyphs in compact source](../examples/association-tuple-markers.ink) · [PlantUML Deployment, arrow heads and circle arrows](https://plantuml.com/deployment-diagram)

The compact reader accepts direction words within a tether such as
`..right..>AuditLog`. It draws the end glyph and reports that the
direction has no effect on placement. After a bare shaft, a glued
bare name can lose a direction prefix. Separate `.. Review` with a
space to keep the whole alias. Run `npm run examples -- association-tuple-directions`.

[Directed compact tether](../examples/association-tuple-directions.ink) · [PlantUML Class, Changing arrows orientation](https://plantuml.com/class-diagram)

Use bracketed options such as `..[dashed]..` in compact source that
needs to retain the PlantUML spelling. The parser validates the options
and reports that the tether keeps its base pen. Choose a different pen
with `associationAttachment.style` in JSON. Run `npm run examples -- association-tuple-brackets`.

[Bracketed tether example](../examples/association-tuple-brackets.ink) · [PlantUML Class, Bracketed relations style](https://plantuml.com/class-diagram)

Source can also contain trailing paint and style groups such as
`.. Checklist #teal <<audit>> : Review`. The compiler marks the paint
and the style group, and the tether keeps its base pen. The caption
after the colon is displayed. Run `npm run examples -- association-tuple-trailers`.

[Compact tether suffixes](../examples/association-tuple-trailers.ink) · [PlantUML Class, Inline relation styles](https://plantuml.com/class-diagram) · [PlantUML CSS-like style targets](https://plantuml.com/style-evolution)

Quoted or slash captions before the box receive a located notice.
Use `(Sender, Receiver) .. "first"/owner Record : Receipt` to retain
that source spelling and show `Receipt` on the tether. Quote a name
such as `"/Record"` to keep the leading slash in the box name.
Run `npm run examples -- association-tuple-end-captions`.

[Compact end captions](../examples/association-tuple-end-captions.ink) · [PlantUML Class, Role label to associations](https://plantuml.com/class-diagram#e7c09eecc1d616b2)

[Runnable example](../examples/association-box.json) · [Caption and paint example](../examples/association-tether-paint.json) · [OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Class, Association classes](https://plantuml.com/class-diagram)
