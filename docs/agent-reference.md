# Agent authoring reference

Use [v1 diagram JSON](../schema/diagram-v1.json) for Class diagrams. Give each
class a stable identifier and use relationship kind names. For Generalization,
set `from` to the specific class and `to` to the general class. Placement uses
`direction` or `layout.direction`. Layout supplies coordinates and shape
markers from the model.

Set `theme` to `paper` (default), `pastel`, `blueprint`, `chalk` or `clean`
to choose the base appearance. Page styles and authored text and shape
paint apply over the theme. The renderer selects the drawing implementation and
its bundled font. Run `npm run examples -- base-appearance`, then change the
theme in the [loading example](../examples/base-appearance.json) to compare.

In compact source, put one `theme chalk` declaration at document scope.
A configuration can supply the declaration. Give each document a single
base theme across its configurations and source. Run
`npm run examples -- base-theme-source`.
[Compact inspection dispatch](../examples/base-theme-source.ink)

Set `colorScheme` to `dark` for a neutral dark page with Paper, Pastel
or Clean. Blueprint and Chalk bring their own contrasting ink. An
authored page background and explicit classifier paint still apply.
Use `npm run examples -- dark-color-scheme` to see the contrast on the
[inspection queue](../examples/dark-color-scheme.json).

The CLI applies `--dark-mode`, `--theme NAME` and `--seed NUMBER`
to every diagram it validates, compiles or renders. To keep an editable
SVG with a chosen appearance, run

```sh
inkstick render examples/base-theme-source.ink --theme clean --dark-mode --seed 27 --metadata -o inspection.svg
inkstick extract inspection.svg --model
```

A `styleRules` entry may specify `colorScheme`. The renderer selects
matching and unqualified entries before applying the normal cascade.
When a diagram omits `colorScheme`, `light` rules apply. A diagram's
`theme` sets its base paint. Run `npm run examples -- scheme-style-rules`
to try [day and night relationship colors](../examples/scheme-style-rules.json).

In compact source, add `@media (prefers-color-scheme:dark)` near the
end of a `<style>` element. Its BackgroundColor, LineColor and FontColor
declarations and subsequent color declarations in the same element
apply in the dark scheme. A later `<style>` starts with ordinary colors.
Render the [ferry release example](../examples/source-media-colors.ink)
with `inkstick render examples/source-media-colors.ink --dark-mode -o ferry.svg`.
[PlantUML style syntax](https://plantuml.com/style-evolution) · [PlantUML dark media example](https://github.com/plantuml/plantuml/discussions/882) · [Media Queries Level 5 §12.5](https://www.w3.org/TR/mediaqueries-5/#prefers-color-scheme)

Set `exportOptions.svg.responsiveColorScheme` to `true` for a single SVG
that follows the viewer's preferred color scheme. The renderer measures two
complete appearances with the same canonical geometry inputs and seed.
Their outer viewport uses the larger width and height from both renders.
Use `image.responsive.light` and `image.responsive.dark` to inspect each
measurement. `image.layout` and static exports use the root `colorScheme`
fallback, which defaults to light. Editable metadata retains the flag and
conditional style rules. Run `npm run examples -- responsive-colors`, then
open the SVG and switch browser appearance to see the title resize.

```sh
inkstick compile examples/source-media-colors.ink --responsive-colors -o ferry.json
inkstick render ferry.json --dark-mode --metadata -o ferry.svg
```

The CLI `--responsive-colors` option writes the canonical setting for
each diagram in a document set. Add `--dark-mode` to select the dark
fallback for print, raster and editor exports.
[Responsive cargo handoff](../examples/responsive-colors.json) · [Media Queries Level 5 §12.5](https://www.w3.org/TR/mediaqueries-5/#prefers-color-scheme)

Set `colorMode` to `monochrome` or `reverse` to project finished diagram
paints after the renderer measures the drawing. `color` keeps ordinary
paint. Grayscale uses the integer weighted average of the sRGB channels.
Reverse subtracts that value from 255. Alpha, authored colors, links and
the measured positions remain available in the same model.
Run `npm run examples -- canonical-color-mode`.
[Cargo seal example](../examples/canonical-color-mode.json) · [PlantUML monochrome and reverse colors](https://plantuml.com/skinparam)

In compact source, use `skinparam monochrome true`, `reverse` or `false`.
The final global setting applies to the whole drawing. Write these values
in lowercase. CSS and stereotype-qualified monochrome declarations
produce an explanatory diagnostic. Run `npm run examples -- source-color-mode`.
[Night dispatch proof](../examples/source-color-mode.ink) · [PlantUML Black and White](https://plantuml.com/skinparam#black-and-white)

Use an `element` rule for panel, outline and text colors shared across
boxed classifiers. In compact source, a dark color stays beside its
ordinary declaration in the cascade. A later `arrow` rule can keep
its own line color in both schemes. Run
`npm run examples -- structural-element-colors`.
[Shared inspection colors](../examples/structural-element-colors.ink)

Set `HeadColor` in a compact `arrow` rule to paint structural arrowheads.
A following dark media value supplies the alternate ink. The connector
captures these values at its source line. A direct arrow color owns
both its shaft and its heads. Run `npm run examples -- media-graph-heads`.
[Strait permit arrows](../examples/media-graph-heads.ink) · [PlantUML color syntax](https://plantuml.com/color)

Each diagram can carry up to 4,000 `styleRules`. Conditional head
defaults can generate more than one rule per connector. Split a longer
source into [independent diagrams](document-sets.md).

Set `hyperlinkColor` and `hyperlinkUnderline` on a canonical text
style to paint the inline links in that caption. Inline links inherit
the diagram's link options for fields the caption omits. Automatic
contrast follows the link's surface. An element URL wraps the complete
element and uses its ordinary text paint. Run
`npm run examples -- scoped-link-paint`.
[Scoped link paint example](../examples/scoped-link-paint.json) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

Compact `HyperlinkColor` sets inline link ink in a supported role.
Use a dark media declaration for an alternate scheme, or use
`#?LIGHT:DARK` to choose based on the link's surface contrast.
Run `inkstick render examples/source-link-colors.ink --dark-mode -o links.svg`.
[Compact harbor links](../examples/source-link-colors.ink) · [PlantUML style-based link colors](https://plantuml.com/link#using-global-style) · [Automatic Font Color](https://plantuml.com/color#automatic-font-color)

Start with the [Class example](../examples/class.json) and check the
[supported notation](coverage.md).

For compact Class text, start with [the equivalent source](../examples/class.ink).
Use `class ID` for a declaration and `Specific --|> General` for a
generalization. Assign a separate display label with `class "Display" as ID`.

After a Class or Object owner has appeared, write `Reader ()- Owner`
or `Owner --() Reader` for a separate Interface occurrence. Use a
named `circle` when other relationships need to share the identity.
[Anonymous Interface stems](lollipop-reading.md) · [PlantUML Class, Lollipop interface](https://plantuml.com/class-diagram)

Keep member rows in written order with compact section separators or the
canonical `memberCompartments` field. A note can select a field or overload
with `attachment.member`. A relationship can select a displayed row with
`fromMember` or `toMember` while its endpoints keep the owner IDs.
[Ordered compartments](classifier-compartments.md) · [Graph notes](graph-notes.md) · [Member links](member-links.md)

Use `class Ledger<Key, Value>` for a displayed generic signature. Canonical
inputs keep the labels in `templateParameters` and original punctuation in
`templateCaption` when needed. Use `skinparam genericDisplay old` for
inline signatures. [Generic classifier captions](generic-classifier-captions.md)

Use `layoutOptions.aspectRatio` for a graph's width divided by height.
Compact `!pragma ratio` uses height divided by width.
[Graph proportions](graph-layout-options.md#graph-proportions)

Set `skinparam linetype ortho` or `skinparam linetype polyline` for
compact structural connector routing. Canonical graphs also accept
`layoutOptions.edgeRouting: "spline"`. Set `groupInheritance` in the graph
options or a global Class/Object skinparam to share eligible parent heads.
[Graph edge routing](edge-routing.md)

Use `class Carrier extends Shipment implements Traceable` to author
Generalization and Realization alongside Class members.
[Classifier inheritance clauses](classifier-clauses.md)

Canonical Class and Object sheets accept `mixedView: true` for shared
structural contours and flat State symbols. Use `allowmixing` in compact
source for the corresponding Class view.
[Mixed structural views](mixed-structural-views.md)

Add `<<Tracked>><<Custody record>>` after a classifier name or alias to
display two stereotype labels in that order. One ordinary label uses `stereotype`
in the model, and multiple labels use `stereotypes`. The node keeps its ID
for every relationship. Run the [dispatch card example](../examples/classifier-labels.ink)
with `npm run examples -- classifier-labels`. [PlantUML Class Diagram, Notes and stereotypes](https://plantuml.com/class-diagram)

Use an explicit module bundle for shared compact source. MCP accepts
`preprocess.modules` on validation and rendering. The CLI resolves local
modules relative to the including file, with repeatable `--include-path`
search directories. See [source preprocessing](preprocessing.md) for named
envelope and subpart selection. Supply explicit
[configuration fragments](source-configurations.md) with `--config` in the
CLI or `preprocess.configurations` in MCP.

For a Sequence model, list the lifelines in `participants` in display order
and the messages in `events` in conversation order. Each message uses `from`
for its sender and `to` for its receiver. See the [lookup and reply example](../examples/sequence.json).

Compact Sequence text can infer participants from a conversation.
Use an [intentional empty interaction](empty-interactions.md) for a
sheet whose body emits no interaction content.
Write the request as `Reader -> Library: lookup` and its reply as
`Library --> Reader: found`. Use `->>` for a plain asynchronous message.

For Class member compartments, put attribute rows in `attributes` and
operation signatures in `operations`. Use a member object to specify
`name`, `visibility`, `type`, or `parameters`. Member arrays also accept
literal display strings.

For rectangular Classifiers use `style.text` for shared typography and
`headerTextStyle`, `memberTextStyle` or `stereotypeTextStyle` for one role.
Reuse typography with `styleRules` and a selector by kind, stereotype
name or node ID. Use `mono`, `diagram`, a captured family or a declared
alias for `font`. [Runnable Classifier typography examples](font-snapshots.md#style-rectangular-classifiers)
In compact source use `skinparam classFontName`, `classAttributeFontName`
or `classStereotypeFontName` with the desired family. The CLI accepts
`--font NAME=PATH` for a local snapshot used by these declarations.
Use `FontName` inside `class` or `object` blocks within `<style>`. Nest
a `.Tracked` block to scope it to that stereotype's owning nodes.
[Runnable Class style source](../examples/registered-font-classifier-style.ink)

In Class text, member rows can sit inside the class body or follow
`ClassID :`. Use a standalone `}` to close a multiline body. See the
[typed member example](../examples/class-members.ink).

Use `Whole *-- Part` for composition and `Whole o-- Part` for aggregation.
In JSON, `from` identifies the whole. Directed dependencies and realizations
instead use client or implementation as `from`. A caption after `:` maps to
the relationship's `label`.

Use `style.text` on a graph edge to style its central and end captions.
An `edge` rule can select by kind or edge ID across a diagram.
In compact graph source, use `skinparam ArrowFontName` or an `arrow`
selector in `<style>` with `FontName`.
[Runnable relationship typography example](font-snapshots.md#style-a-relationship-caption)

Set `style.color`, `style.width` and `style.dash` on a graph relationship
to paint its shaft in logical units. Attach `styleClasses` to reuse an
`edge` rule with `selector.styleClass`. Use `excludeIds` to omit individual
relationships. Inline paint applies after the rule cascade.
Run `npm run examples -- graph-relationship-style`.
[Relationship stroke and caption example](../examples/graph-relationship-style.json)

[Relationship and message paint](edge-style-contract.md) describes the
shared `EdgeStyleSchema` and `GraphEdgeStyleSchema`.

Set `labelPresentation.visibility` to display a visibility glyph beside a
Graph relationship's caption. Use `visibilityIcons.size: 0` to display the
visibility symbol as text. In compact Graph source, start the caption with
the symbol, as in `Counter *-- Receipt : - file receipt`.
[Visibility on relationship captions](relationship-label-visibility.md)

Use `style.strokeGradient` to paint a relationship shaft with two colors.
The endpoint glyphs inherit the shaft gradient. Use `style.headGradient`
for independent glyph paint or pass `null` to select the scalar color.
Run `npm run examples -- graph-relationship-gradients`.
[Graph relationship gradients](../examples/graph-relationship-gradients.json) · [SVG 2 linear gradients](https://www.w3.org/TR/SVG2/pservers.html#LinearGradients)

Use `style.headColor` for a scalar endpoint color independent of the shaft.
A separate `headGradient` supplies both glyph stops when present. Use the
literal `none` to suppress endpoint glyphs while preserving the relationship
kind, direction and route. These values also work in graph `edge` style rules.
Run `npm run examples -- graph-endpoint-colors`.
[Graph endpoint colors](../examples/graph-endpoint-colors.json)

Use a `visibility-icon` rule to change the paint of a caption glyph.
Select a visibility level or edge ID in the rule.
[Visibility glyph paint](visibility-caption-paint.md)

Set `visibilityIcons` on a classifier or Object to tailor its member glyphs.
Set `visibilityIconStyle` on an individual row to apply its paint last.
[Visibility glyphs on Class and Object rows](member-visibility-glyphs.md)

In compact graph source, use `HeadColor` in an `Arrow` stylesheet block or
write `skinparam ArrowHeadColor`. Each relationship captures the preceding
head setting. Use a literal color, a two-stop gradient or `none`.
Run `npm run examples -- graph-head-color-source`.
[Compact graph endpoint colors](../examples/graph-head-color-source.ink) · [PlantUML CSS styles](https://plantuml.com/style-evolution) · [PlantUML color syntax](https://plantuml.com/color)

Place `<<style>>` groups after a relationship's second endpoint and optional
`[[URL]]`, before its caption. For a qualified arrowhead color, the first
matching style group in that order wins. The model keeps the groups in
`styleClasses`, separately from either endpoint's stereotypes.
Run `npm run examples -- graph-relationship-classes`.
[Graph relationship classes](../examples/graph-relationship-classes.ink) · [PlantUML user-defined style targets](https://plantuml.com/style-evolution)

Qualified `Arrow` blocks apply preceding `LineColor`, `LineThickness` and
`LineStyle` declarations to a tagged relationship. The first matching group
wins each shared property. Later groups can add properties the first group
leaves unspecified. Unqualified defaults apply across the whole sheet.
Run `npm run examples -- graph-qualified-shafts`.
[Graph qualified shaft styles](../examples/graph-qualified-shafts.ink)

Put a comma-separated bracket inside a compact graph arrow for one
relationship's paint. For example, `-[#358367,dashed,thickness=3]->` uses
green ink and a dashed shaft. `hidden` keeps the relationship in layout
and suppresses the shaft and heads. Its caption remains visible. An
explicit bracket color paints both shaft and head.
Run `npm run examples -- graph-inline-shafts`.
[Graph inline shaft options](../examples/graph-inline-shafts.ink) · [PlantUML Class diagram](https://plantuml.com/class-diagram)

Set `labelPlacement: "node"` on a graph relationship to place its center
caption in the shaft. Use `labelFrameStyle` for an optional frame and
`style.text` for the caption. State source accepts `-[node]->` and
`skinparam stateDiagramEdgeLabelStyle node` for the whole sheet.
[Inline relationship captions](inline-edge-captions.md)

Use `.together([...nodeIds])` or `layoutGroups` to keep graph nodes close
while their model owners stay intact. [Invisible graph layout groups](layout-groups.md)

Use `layoutOptions.balanceInterfaceLabels` to balance the reserved space
above a compact interface glyph. [Balanced interface captions](interface-caption-space.md)

Component, Deployment and Use Case support layered bracket options.
Inkstick draws one pen using the first color and the final line and
thickness options. A `hidden` option in any layer hides
the shaft and heads. Run `npm run examples -- description-arrow-options`.
[Description arrow options](../examples/description-arrow-options.ink) · [PlantUML Deployment bracketed arrows](https://plantuml.com/deployment-diagram)

Use `#line:358367;line.dotted;text:7652a1` after the target for a scalar
relationship paint suffix. Put a space before the caption colon when
using semicolon clauses or named fields. For a styled link, put the
paint first, then its optional URL and the `<<style>>` groups.
Run `npm run examples -- graph-link-paint`.
[Graph link paint](../examples/graph-link-paint.ink) · [PlantUML inline relation style](https://plantuml.com/class-diagram)

Use `style.parallel.shafts` for two through 32 individually painted shafts
on one graph relationship. Each shaft can set its stroke, width, pattern
and endpoint paint. `style.parallel.gap` provides the clear space between
adjacent stroke widths and defaults to two units. A hidden shaft keeps
its space. The relationship retains one identity, caption and route.
Run `npm run examples -- graph-parallel-arrows`.
[Graph parallel arrows](../examples/graph-parallel-arrows.json)

Use `kind: "view-connection"` or `.viewConnect(from, to, options)` for
a drawing connection. The route can carry open navigation markers,
literal end captions, a name, and paint. Use `sourceRole` and
`targetRole` for a caption such as `7..2`. Drawing XMI retains the view
edge in its canonical data and projects semantic Dependencies separately.
Run `npm run examples -- package-view-connections`.
[Package view connections](../examples/package-view-connections.json) · [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

For two Packages in compact source, `A -- B` gives an unheaded drawing
connection. `A --> B` and `A <-- B` choose the open end while preserving
the written endpoint order. `A ..> B` gives a Dependency with its own
client and supplier. Quoted end captions remain literal, and the brackets
accept the layered paint options. Run `npm run examples -- package-view-source`.
[Package source view connections](../examples/package-view-source.ink) · [PlantUML description links](https://plantuml.com/deployment-diagram)

On a Package view connection, `<|--`, `--*`, `--||>` and `==>>` select
a source triangle, filled diamond, barred triangle and bold filled
arrow respectively. A target half-arrow uses two slashes or two
backslashes. Bare dotted triangles retain Realization semantics.
Run `npm run examples -- package-outer-views`.
[Package outer endpoint views](../examples/package-outer-views.ink) · [PlantUML description arrow heads](https://plantuml.com/deployment-diagram)

Mixed Class and Object views can use Package declarations with brace
bodies. A graphical link incident on a Package keeps its written ends,
including when the declaration follows the link. Dotted Dependencies
and Realizations retain their semantic clients and suppliers. Run
`npm run examples -- mixed-package-views`.
[Mixed Package views](../examples/mixed-package-views.ink) · [PlantUML Class packages](https://plantuml.com/class-diagram)

Set `descriptionShape` to `component` or `artifact` on a `kind: "group"`
node to give a visual scope an icon. Set `container: true` to reserve
interior space even when the scope is empty. The builder's
`description` method creates the corresponding typed element. Use
`node('group', ...)` to keep the presentation separate from UML
identity. Run `npm run examples -- package-description-stencils`.
[Package description stencils](../examples/package-description-stencils.json) · [PlantUML nestable elements](https://plantuml.com/deployment-diagram)

Give a Component or Artifact stencil ordered `descriptionSections`.
Each section accepts a `title`, literal `rows`, and a `separator` of
`none`, `solid`, `dotted`, `double`, or `thin`. The section defaults
to a solid separator. A scope's children start below the prose. Run
`npm run examples -- description-box-prose`.
[Description prose example](../examples/description-box-prose.json) · [PlantUML description blocks](https://plantuml.com/deployment-diagram)

Use `descriptionShape` to select `rectangle`, `frame`, `card`, `agent`,
or `label` on a visual group. Rectangle, frame and card can hold
children. A frame sizes its clipped title tab from the measured heading.
The label displays text on a transparent surface by default. The SDK
exposes the supported shapes and their roles through `descriptionShapes`
and `descriptionShapeDefinitions`. Run `npm run examples -- description-rectangles`.
[Rectangular description stencils](../examples/description-rectangles.json) · [PlantUML nestable elements](https://plantuml.com/deployment-diagram) · [OMG UML 2.5.1, Annex A](https://www.omg.org/spec/UML/2.5.1/PDF)

`descriptionShape` also accepts `file`, `folder` and `package`. File
and Folder use visual groups. Package can carry a UML Package identity
and namespace. Links attach to the visible fold or tab outline. Run
`npm run examples -- folded-description-stencils`.
[File, Folder and Package example](../examples/folded-description-stencils.json) · [PlantUML structural shapes](https://plantuml.com/deployment-diagram) · [OMG UML 2.5.1 §12.2.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Write `file` and `folder` with a plain name or a quoted caption and
`as` alias. Multiline braces hold children. With a description reader,
a `package` can hold these stencils while keeping its namespace identity.
Run `npm run examples -- folded-description-source`.
[Folded source example](../examples/folded-description-source.ink) · [PlantUML packages and nested elements](https://plantuml.com/deployment-diagram)

Use `descriptionShape` values `action`, `process`, `hexagon` and `node`
for structural stencils. Action, Process and Hexagon use visual groups.
The Node silhouette can represent a Device or ExecutionEnvironment. A
connector to the Process recess attaches inside the left edge of its
bounding box. Run `npm run examples -- polygonal-description-stencils`.
[Polygonal stencils example](../examples/polygonal-description-stencils.json) · [PlantUML structural shapes](https://plantuml.com/deployment-diagram) · [OMG UML 2.5.1 §19.4.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Write `action`, `process` and `hexagon` declarations with plain names
or quoted captions and aliases. In a description view, `node` retains
its typed Device or `<<executionEnvironment>>` role and uses
the measured Node stencil. Run `npm run examples -- polygonal-description-source`.
[Polygonal source example](../examples/polygonal-description-source.ink) · [PlantUML Declaring element](https://plantuml.com/deployment-diagram)

Use `descriptionShape` values `cloud` and `queue` for nestable
visual groups with curved boundaries. Their connectors meet the measured
outline and their contents retain their own identities. Run
`npm run examples -- curved-description-stencils`.
[Curved stencils example](../examples/curved-description-stencils.json) · [PlantUML nestable elements](https://plantuml.com/deployment-diagram)

Write `cloud` or `queue` with a source name or quoted alias. Multiline
braces can contain descriptions. A plain `queue` in a conversation
declares a Sequence participant. A neighboring structural declaration
can select the Queue stencil. Run `npm run examples -- curved-description-source`.
[Curved source example](../examples/curved-description-source.ink) · [PlantUML deployment elements](https://plantuml.com/deployment-diagram) · [PlantUML sequence participant declarations](https://plantuml.com/sequence-diagram)

Use `description('database', ...)` for the structural Database
stencil with measured prose. The `database` node kind also provides
a compact cylinder in Deployment and Flowchart diagrams. Both
provide visual placement and keep any nested UML identities intact.
Run `npm run examples -- database-description-stencils flowchart-database`.
[Database stencils example](../examples/database-description-stencils.json) · [Flowchart database example](../examples/flowchart-database.json) · [PlantUML deployment elements](https://plantuml.com/deployment-diagram)

Write `database` with a plain or quoted name alongside a structural
declaration to select the Database stencil. In a Sequence conversation
it declares a participant. Run `npm run examples -- database-description-source`.
[Database source example](../examples/database-description-source.ink) · [PlantUML declaring participants](https://plantuml.com/sequence-diagram)

Use `descriptionShape: "stack"` or a `stack` source declaration for a
group with an open rim. Its side walls receive links inside the
projecting shoulders. Run `npm run examples -- stack-description-source`.
[Stack source example](../examples/stack-description-source.ink) · [PlantUML deployment elements](https://plantuml.com/deployment-diagram)

Use `descriptionShape: "storage"` for oval visual scopes. The oval
fits the measured child rectangles and its caption and prose remain
inside the curved boundary. Run `npm run examples -- storage-description-stencils`.
[Storage example](../examples/storage-description-stencils.json) · [PlantUML nestable elements](https://plantuml.com/deployment-diagram)

Use `descriptionShape: "circle"` for a graphical ball with an external
caption. The `interface` stencil can carry a Provided Interface
identity. Links meet the ball and route around the caption below it.
Run `npm run examples -- circular-description-stencils`.
[Circle and Interface example](../examples/circular-description-stencils.json) · [PlantUML declaration shapes](https://plantuml.com/deployment-diagram) · [OMG UML 2.5.1 §10.4.4](https://www.omg.org/spec/UML/2.5.1/PDF)

In a Deployment description view, a declaration such as `node Host`
can establish the structural context for `interface` and `circle`.
With Class syntax, `circle` declares a compact named Interface and an
ordinary `interface` can hold operations. Run
`npm run examples -- circular-description-source`.
[Circle and Interface source example](../examples/circular-description-source.ink) · [PlantUML declaration shapes](https://plantuml.com/deployment-diagram)

In Deployment description source, a bare name first used in a link
creates an opaque Interface-shaped endpoint in the current scope.
Declare typed endpoints before their first use and use `[Name]` to
write a Component endpoint inline. Run
`npm run examples -- implicit-description-endpoints`.
[Implicit endpoint example](../examples/implicit-description-endpoints.ink) · [PlantUML Linking elements](https://plantuml.com/deployment-diagram)

Write `storage` with a name or quoted alias to select an oval scope
from text. Multiline braces can hold another Storage or other
elements. Run `npm run examples -- storage-description-source`.
[Storage source example](../examples/storage-description-source.ink) · [PlantUML nesting](https://plantuml.com/deployment-diagram)

Use `descriptionShape` values `actor`, `actor-business`, and `person`
for figures with external captions. The Actor stencils can carry a
UML Actor identity, and Person is a visual group. The diagonal marks
the Business Actor view. Run `npm run examples -- people-description-stencils`.
[People stencils example](../examples/people-description-stencils.json) · [OMG UML 2.5.1 §§18.1.4 and 18.2.1](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Business Actor](https://plantuml.com/use-case-diagram#business-use-case)

Use `descriptionShape: "usecase"` or `"usecase-business"` for an oval
with measured prose. A titled separator opens a gap for its caption.
The underlying Use Case and its relationships remain available in XMI.
Run `npm run examples -- use-case-description-stencils`.
[Use Case stencils example](../examples/use-case-description-stencils.json) · [OMG UML 2.5.1 §§18.1.4 and 18.2.5](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Usecases description](https://plantuml.com/use-case-diagram)

Use `style.actorStyle` on an Actor node or actor participant to choose
`stickman`, `awesome`, or `hollow`. The selection keeps the identity,
caption and relationship geometry. [Actor silhouettes](actor-silhouettes.md) In compact source,
a diagram-wide `skinparam actorStyle hollow` supplies the default.

For native Business Actor and Business Use Case stencils, use `actor/` or
`usecase/`, or put the slash after the short form's closing delimiter.
Use an alias for repeated references to a caption with spaces. The
Use Case reader keeps the Actor and Use Case roles for typed associations,
Include and Extend. Run `npm run examples -- business-description-source`.
[Business notation example](../examples/business-description-source.ink) · [PlantUML Business Use Case](https://plantuml.com/use-case-diagram#business-use-case)

A bare or quoted endpoint that first appears in a Use Case link uses the
Actor silhouette and a graphical connection. Declare the Actor before
the link, or use `:Actor:` shorthand, to author a UML Actor identity.
Run `npm run examples -- implicit-use-case-actors`.
[Implicit Actor example](../examples/implicit-use-case-actors.ink) · [PlantUML Basic example](https://plantuml.com/use-case-diagram#basic-example) · [OMG UML 2.5.1 §18.2.1](https://www.omg.org/spec/UML/2.5.1/PDF)

Actor captions sit below the icon. Ordinary Use Case captions occupy the
oval. Their bounds follow the rendered text, including bundled fallback
glyphs, and `style.background` paints the icon or oval.
Run `npm run examples -- use-case-caption-metrics`.
[Painted caption example](../examples/use-case-caption-metrics.json) · [OMG UML 2.5.1 §18.1.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Use builder `description('boundary', id)`, `description('control', id)` and
`description('entity', id)` for the circular Description stencils. Each
keeps a `group` role with an exterior caption. Connect these drawing
symbols with `viewConnect`. Run `npm run examples -- robustness-description-stencils`.
[Boundary, Control and Entity example](../examples/robustness-description-stencils.json) · [PlantUML Declaring element](https://plantuml.com/deployment-diagram)

Use `description('collections', id)` to draw an opaque stack of collections.
Its two faces share one measured caption and one graphical attachment area.
Run `npm run examples -- collections-description-stencil`.
[Collections example](../examples/collections-description-stencil.json) · [PlantUML Declaring element](https://plantuml.com/deployment-diagram)

Native `person`, `boundary`, `control`, `entity` and `collections` select
these stencils alongside structural Description elements. In Sequence source,
`boundary`, `control`, `entity` and `collections` select participant heads.
Run `npm run examples -- people-robustness-description-source`.
[Native stencil example](../examples/people-robustness-description-source.ink) · [PlantUML Deployment](https://plantuml.com/deployment-diagram) · [PlantUML Sequence participants](https://plantuml.com/sequence-diagram#declaring-participant)

Add `<<role>>` after the name or alias to label an Actor, Boundary, Control,
Entity, Database or Queue in a compact Deployment view. A quoted name
without an alias stays available as a quoted relationship endpoint.
Run `npm run examples -- source-description-stereotypes`.
[Return authorization example](../examples/source-description-stereotypes.ink) · [PlantUML Deployment stereotypes](https://plantuml.com/deployment-diagram)

For a language-specific classifier box, set `classifierNotation` or use
`diagram('class').classifier('protocol', id)`. Annotation and Protocol
use Interface identity. Entity, Exception, Record, Dataclass, Struct,
Metaclass and Stereotype use Class identity. An authored `spot` changes
the derived mark. Build the preview with `npm run examples -- classifier-notations`.
[Classifier notation example](../examples/classifier-notations.json) · [PlantUML Declarative element](https://plantuml.com/class-diagram#96f154df2bc1cb46) · [OMG UML 2.5.1 §§9.2 and 10.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Prefix a compact classifier declaration with `+`, `-`, `#` or `~` to
record its visibility. For JSON and builders, use `node.visibility`.
[Classifier visibility guide and example](classifier-visibility.md)

Use `skinparam ClassAttributeIconSize` and root `visibilityIcon` CSS to
size and color member and relationship caption glyphs in compact source.
[Compact visibility icon settings](source-visibility-settings.md)

Use a leading dash as part of a compact Class name or alias by writing
`class -Desk`. [Class names with leading dashes](source-leading-dash-names.md)

Write `Parcel.Manifest` for a dashed association or
`class Parcel.Manifest` for a qualified declaration.
[Compact dotted Class relationships](source-compact-dotted-relationships.md)


An `entity` brace body, a Class companion, or explicit `diagram class`
selects the Entity classifier in text. A reopened Entity adds members to
its existing classifier identity. Use `npm run examples -- entity-classifier-source`.
[Entity classifier source](../examples/entity-classifier-source.ink) · [PlantUML Declarative element](https://plantuml.com/class-diagram#96f154df2bc1cb46)

Canonical nodes can carry a `qualifiedName` array of name segments.
`nodeQualifiedName(node)` returns that path, with the node ID as a
single-segment fallback. Use `NodeNameIndex.find(path)` for an exact
path and `findShort(name)` for candidates in diagram order. Relationships
continue to reference node IDs. Run `node examples/qualified-name-lookups.mjs`.
[Qualified-name lookups](../examples/qualified-name-lookups.mjs) · [OMG UML 2.5.1 §§7.4.3.1–2](https://www.omg.org/spec/UML/2.5.1/PDF)

Set `namespaceLayout: "compact"` in JSON or builder options to draw an
eligible single-child package chain in one frame. Use
`namespaceDisplaySeparator` to join its captions with a one-line
string. Referenced or hidden package boundaries stay separate. Class
XMI drawing metadata retains the original package paths and ownership.
Run `npm run examples -- compact-namespace-views`.
[Compact namespace view](../examples/compact-namespace-views.json) · [PlantUML Packages and Namespaces Enhancement](https://plantuml.com/class-diagram) · [OMG UML 2.5.1 §§7.4.3.1 and 12.2.4](https://www.omg.org/spec/UML/2.5.1/PDF)

In compact source, use `namespace Fleet {` to open a Package scope and
put the closing brace on its own line. A declaration such as
`namespace "Fleet services" as Fleet {` gives the frame a readable
caption. Descendant name paths use the alias.
Run `npm run examples -- source-namespace-scopes`.
[Freight intake source](../examples/source-namespace-scopes.ink) · [PlantUML Namespaces](https://plantuml.com/class-diagram)

Use `namespace Fleet.Receiving {` to create a missing package along an
explicit dot-separated path. Later scopes such as `Fleet.Dispatch`
reuse the root package. Closing the brace restores the previous scope.
Run `npm run examples -- source-qualified-namespace-scopes`.
[Receiving and dispatch source](../examples/source-qualified-namespace-scopes.ink) · [PlantUML Automatic package creation](https://plantuml.com/class-diagram)

Multiple Package scopes can use the same short name. Each declaration
retains its qualified path and a distinct model ID. A relationship
inside a scope uses the local declarations for its short endpoints.
Run `npm run examples -- source-scoped-short-names`.
[Parallel receiving and dispatch](../examples/source-scoped-short-names.ink) · [PlantUML Namespaces](https://plantuml.com/class-diagram) · [OMG UML 2.5.1 §7.4.3.1](https://www.omg.org/spec/UML/2.5.1/PDF)

To link declared nodes across scopes, write the qualified endpoints,
such as `Receiving.Queue --> Dispatch.Queue`. A leading dot, as in
`.Dispatch.Queue`, starts the lookup at the root.
Run `npm run examples -- source-qualified-namespace-references`.
[Parcel transfer](../examples/source-qualified-namespace-references.ink) · [PlantUML Namespaces](https://plantuml.com/class-diagram)

A declaration such as `class Harbor.Receiving.Manifest` creates the
missing packages along its path. Use `class "Manifest desk" as
Harbor.Receiving.Manifest` to keep a readable caption while preserving
the qualified identity. Members remain on the last element in the path.
Run `npm run examples -- source-qualified-classifiers`.
[Harbor layout](../examples/source-qualified-classifiers.ink) · [PlantUML Automatic package creation](https://plantuml.com/class-diagram)

A qualified Class relationship can introduce its endpoints. Later
declarations can supply their classifier kind and members while the
relationship keeps the same IDs. An unheaded `--` or dependency
`..>` can select Class source. A standalone `-->` with two dotted
names remains a Sequence message with flat participant captions.
Run `npm run examples -- source-implicit-qualified-endpoints`.
[Registry handoff](../examples/source-implicit-qualified-endpoints.ink) · [PlantUML Automatic package creation](https://plantuml.com/class-diagram)

Use `set separator none` to keep dots inside a single authored name.
Use `set namespaceSeparator .` to restore dotted package paths for
later statements. Sequence names stay flat and report a located warning
when a separator command appears.
Run `npm run examples -- source-namespace-separator-defaults`.
[Parcel names](../examples/source-namespace-separator-defaults.ink) · [PlantUML Packages and Namespaces Enhancement](https://plantuml.com/class-diagram)

Use `set namespaceSeparator ::` or another admitted punctuation
separator to write qualified names with that glyph. With `::`,
`::Harbor::Dispatch` starts at the root. Dots remain part of a name
segment until you restore the dot separator. Bare `namespace` scopes
use ASCII separators. Classifier declarations also accept supported
Unicode separators. Use `.` or `none` for `Owner::member` or
`Map::key` row endpoints.
Run `npm run examples -- source-configured-namespace-separators`.
[Harbor dispatch](../examples/source-configured-namespace-separators.ink) · [PlantUML Namespaces](https://plantuml.com/class-diagram)

Use `!pragma useIntermediatePackages false` to draw eligible
package chains in a single frame. The final separator setting joins
those captions. The namespaces and their qualified paths remain in
the model. Set the pragma to `true` to draw nested frames.
Run `npm run examples -- source-namespace-compaction-pragma`.
[Harbor reading](../examples/source-namespace-compaction-pragma.ink) · [PlantUML Packages and Namespaces Enhancement](https://plantuml.com/class-diagram)

A short relationship endpoint tries the current scope, the root and
then a uniquely named element elsewhere. With multiple candidates and
no local or root match, the endpoint introduces an element in the
current scope. Write a qualified endpoint to choose a specific match.
Run `npm run examples -- source-unqualified-name-resolution`.
[Intake and dispatch queues](../examples/source-unqualified-name-resolution.ink) · [PlantUML Namespaces](https://plantuml.com/class-diagram)

Use `hide Receiving.Item attributes` or `hide Dispatch.Item methods`
to change a compartment on an already declared element. Inside a
namespace, a short selector uses the local declaration first. Quote
absolute paths and paths containing `::` or `/`. An ambiguous short
selector reports where it needs a qualified name.
Run `npm run examples -- source-qualified-member-controls`.
[Receiving and dispatch compartments](../examples/source-qualified-member-controls.ink) · [PlantUML Hide attributes, methods](https://plantuml.com/class-diagram)

For a whole-element control such as `hide Receiving.Hold`, write an
unquoted path. The control resolves after declarations and reads the
completed diagram's separator. With namespaces enabled, a control
inside a package looks for that path inside the package.
Run `npm run examples -- source-qualified-whole-controls`.
[Receiving hold visibility](../examples/source-qualified-whole-controls.ink) · [PlantUML Hide classes](https://plantuml.com/class-diagram)

A Class or Object shaft that touches its bare target can consume a
direction prefix. `Anchor .leftGate.Item` places `Gate.Item` to the
left and reports the consumed span. Write `Anchor . LeftGate.Item`
to keep the full target name and use the shaft's default placement.
Run `npm run examples -- source-compact-terminal-directions`.
[Gate placement](../examples/source-compact-terminal-directions.ink) · [PlantUML Changing arrows orientation](https://plantuml.com/class-diagram)

Use `nodeStereotypes(node)` for selector names and
`nodeStereotypeLabels(node, 'angle')` for printable captions.
The latter honors each label's explicit delimiter choice.
Run `node examples/stereotype-lookups.mjs`.
[Stereotype lookups](../examples/stereotype-lookups.mjs) · [OMG UML 2.5.1 §12.3.4](https://www.omg.org/spec/UML/2.5.1/PDF)

The Class reader accepts native `annotation`, `exception`, `protocol`,
`record`, `dataclass`, `struct`, `metaclass` and `stereotype` boxes with the
same names and member syntax as classes. Annotation, Record and
Dataclass can replace compatible Class or Interface declarations at the
same alias. Other notation keywords fix the first identity. Run
`npm run examples -- classifier-notation-source`.
[Native notation example](../examples/classifier-notation-source.ink) · [PlantUML Declarative element](https://plantuml.com/class-diagram#96f154df2bc1cb46)

Author a custom circled glyph in a Class stereotype group with
`<<(Q,orange) checked>>`. A later spot sets the glyph and paint while
the earlier groups keep their displayed labels. Run
`npm run examples -- classifier-source-spots`.
[Classifier spots example](../examples/classifier-source-spots.ink) · [PlantUML Specific Spot](https://plantuml.com/class-diagram#4b62dd14f1d33739)

Set `spotStyle` on a classifier to specify its ring radius, stroke,
fill, and glyph text style. Radius zero keeps the glyph by itself.
The heading reserves space for the widest mark or ring. Run
`npm run examples -- classifier-spot-style`.
[Canonical spot paint example](../examples/classifier-spot-style.json)

Apply ordered `viewRules` to show or hide classifier spots, stereotype
captions, attributes, operations, or both member areas. A rule can match
all elements, an ID, a semantic node kind, a classifier notation, or a
stereotype name. Use `empty: true` to hide an empty compartment or
`visibility: "private"` to hide private rows. The canonical members and
stereotypes remain available for model interchange. Run
`npm run examples -- classifier-member-views`.
[Member views example](../examples/classifier-member-views.json) · [PlantUML Class visibility](https://plantuml.com/class-diagram)

Compact Class source accepts `hide private members`, `hide empty fields`,
`show RecordAlias methods`, and `hide record circle`. Declare or reference
an ID before selecting its member area. Quote a source name containing
spaces. A visibility prefix applies to rows when the rule is global.
Run `npm run examples -- classifier-member-source`.
[Compact member view example](../examples/classifier-member-source.ink)

Use `area: "element"` or omit the area to control a whole graph element.
`hide` and `show` control the drawn element, its incident relationships,
and the automatic SVG description. Layout keeps the hidden geometry.
`remove` and `restore` control whether the element participates in
layout. Restoring an element preserves its hide or show setting.
Run `npm run examples -- graph-element-views`.
[Whole-element view example](../examples/graph-element-views.json) · [PlantUML Class visibility](https://plantuml.com/class-diagram)

Compact graph source supports `hide Draft`, `show Draft`,
`remove OldArchive` and `restore OldArchive`. Use an unquoted stable alias,
`<<stereotype>>` or `*`. A whole-element command can refer to a later
declaration. In a named scope, a wildcard selects that scope's contents.
Run `npm run examples -- graph-element-source`.
[Compact whole-element example](../examples/graph-element-source.ink)

A node or Port can carry canonical `tags`. Use
`{kind:"tag",value:"internal"}` to address all tagged nodes and Ports,
or `{kind:"port",owner:"Desk",value:"archive"}` for one owned Port.
A hidden Port reserves its square and route space. Removing it also
removes its incident relationships from the view.
Run `npm run examples -- graph-tag-port-views`.
[Port and tag views](../examples/graph-tag-port-views.json) · [PlantUML Deployment ports](https://plantuml.com/deployment-diagram)

Use `{kind:"unlinked"}` to select nodes and Ports without a current
relationship. Earlier removal rules determine what remains connected.
A hidden connection still joins its endpoints. A connected Port also
keeps its owner and its containing scopes linked.
Run `npm run examples -- graph-unlinked-views`.
[Unlinked view example](../examples/graph-unlinked-views.json) · [PlantUML Class visibility](https://plantuml.com/class-diagram)

Write `class Receipt $public $review` or `portout send $public` to
tag elements in compact source. Use `hide $review`, `remove @unlinked`,
or `restore $public` to select elements. A plain Port alias in
`remove send` resolves to its owning element and Port. Run
`npm run examples -- graph-tagged-source graph-port-view-source`.
[Tagged Class source](../examples/graph-tagged-source.ink) · [Port view source](../examples/graph-port-view-source.ink) · [PlantUML tag and unlinked controls](https://plantuml.com/class-diagram)

Set `viewOptions.hiddenAncestors` to `"mask"` to leave a hidden scope and
its descendants out of the layout. Add a `retainHiddenFrames` entry
with an owner ID to keep that frame's outline. Use `when: "always"`
for a persistent outline. `when: "enclosed-content"` retains the frame
only when no authored relationship crosses its contents. Ownership stays
available for XMI. Run `npm run examples -- graph-ancestor-mask`.
[Scoped mask example](../examples/graph-ancestor-mask.json) · [PlantUML scoped elements](https://plantuml.com/deployment-diagram#f36f2582540e74f1)

A native `hide Name` on a populated scope lowers to containment masking.
A hidden composite State keeps its frame when its relationships are
enclosed. Use a qualified name such as `ReceiptCheck.Pending` to refer
to a nested State from the root. Run
`npm run examples -- class-ancestor-mask-source state-ancestor-mask-source`.
[Class scope source](../examples/class-ancestor-mask-source.ink) · [State scope source](../examples/state-ancestor-mask-source.ink) · [PlantUML Composite state](https://plantuml.com/state-diagram#composite-state)

Use `excludeNotations` to exempt selected presentation shapes from a
view rule. Values include `classifier-box`, `interface-circle`,
`association-diamond` and `object-json`. A Record's classifier notation
is `record`. Its exclusion notation is `classifier-box`.
Run `npm run examples -- graph-notation-exclusions`.
[Notation exclusion example](../examples/graph-notation-exclusions.json)

Use `objectNotation: "map"` with ordered `mapEntries` for a keyed table
in a Class or Object diagram. Omit `value` to let a row's key span both
columns. Use `value: ""` to retain an empty second cell. The
`map(id, label, entries)` builder accepts the same rows. Use
`object-map` to exempt this table from an ordered view rule.
Run `npm run examples -- object-map`.
[Map panel example](../examples/object-map.json) · [PlantUML Map table](https://plantuml.com/object-diagram#map-table-or-associative-array)

In compact source, write `map "Dispatch registry" as Registry {` and add
one `key => value` per line inside the braces. A blank right side keeps
an empty value cell. Reassigning an exact key retains its first position
and updates its value. Inkstick's compact `hide` and `show` commands
leave Map panels visible. Use `remove` to take a Map out of the view.
Run `npm run examples -- object-map-source`.
[Compact Map example](../examples/object-map-source.ink)

On a relationship whose endpoint is a Map, set `fromEntry` or
`toEntry` to the exact key. The corresponding node ID still goes in
`from` or `to`. A key is case sensitive and can be empty. The connection
reaches the table wall at the measured cell.
Run `npm run examples -- map-entry-endpoints`.
[Map row endpoints](../examples/map-entry-endpoints.json)

In compact Object or Class source, write `Desk --> Ledger::intake` to
connect to the `intake` row, or use a keyed endpoint on both sides.
Declare the Map first and use its unquoted source alias. A missing key
produces a warning and connects to the whole Map. Run
`npm run examples -- map-entry-source`.
[Compact Map row links](../examples/map-entry-source.ink) · [PlantUML Object, Map table or associative array](https://plantuml.com/object-diagram#map-table-or-associative-array)

Inside a Map body, use `first scan *-> Label` to make a spanning row
and link it to an element already declared as `Label`. Use `*-->` for
a vertical placement hint. A later assignment can update the cell while
the link retains the same key. Run `npm run examples -- map-inline-edges`.
[Inline Map row links](../examples/map-inline-edges.ink)

Sequence participants can use the same `spotStyle` field. The measured
mark and caption share space in each heading and footbox. Run
`npm run examples -- sequence-spot-style`.
[Participant spot styles](../examples/sequence-spot-style.json) · [PlantUML Stereotypes and Spots](https://plantuml.com/sequence-diagram)

Compact description source accepts `rectangle`, `frame`, `card`, `agent`
and `label`, with quoted captions and `as` aliases. Use multiline braces
on `rectangle`, `frame` or `card` to hold children. A link incident on a
visual group preserves its written ends and displayed glyphs. Run
`npm run examples -- description-rectangles-source`.
[Rectangular source example](../examples/description-rectangles-source.ink) · [PlantUML Declaring element](https://plantuml.com/deployment-diagram)

Description stencils accept `style.text`, `headerTextStyle`, and
`stereotypeTextStyle`. The measured caption fits inside or beside its
silhouette. Use `node-header` and `node-stereotype` rules for defaults.
Run `npm run examples -- description-caption-typography`.
[Records transfer](../examples/description-caption-typography.json) · [PlantUML Deployment](https://plantuml.com/deployment-diagram)

Set `descriptionShape` in a graph text selector to select the drawn
stencil. This lets two visual groups use different caption styles based
on their silhouettes. Run `npm run examples -- description-shape-selectors`.
[Export staging](../examples/description-shape-selectors.json) · [PlantUML Deployment](https://plantuml.com/deployment-diagram)

Canonical Actor, UseCase, Component, Artifact, Device and
ExecutionEnvironment headings use the same measured typography.
Run `npm run examples -- implicit-graph-caption-typography`.
[Manifest release request](../examples/implicit-graph-caption-typography.json)

Legacy font settings such as `ActorFontColor` and `QueueFontSize`
also select their Deployment and Component stencils. Use a
`skinparam queue` block to group that stencil's font settings.
Run `npm run examples -- source-description-shape-fonts`.
[Receiving bay plan](../examples/source-description-shape-fonts.ink) · [PlantUML Skinparam](https://plantuml.com/skinparam)

Place `left`, `right`, `up` or `down` in a structural arrow shaft to
select its placement. The first letter and the short forms `le`, `ri`
and `do` also work. A semantic arrow reads that placement along its
model ends. A visual group or Package connection keeps its written
direction and navigation end. Run `npm run examples -- graph-explicit-directions`.
[Structural direction example](../examples/graph-explicit-directions.ink) · [PlantUML Class arrow orientation](https://plantuml.com/class-diagram) · [PlantUML State arrow direction](https://plantuml.com/state-diagram)

Combine a direction and bracket paint within one structural arrow.
`-ri[#navy,dashed]->` selects rightward placement and a dashed blue
shaft. The color, line style and direction keep their own source spans.
Run `npm run examples -- graph-painted-directions`.
[Painted directions](../examples/graph-painted-directions.ink) · [PlantUML State line color and style](https://plantuml.com/state-diagram)

State views reserve a description compartment below each leaf State
heading. Set `stateDescription: "nonempty"` to collapse empty leaf
compartments. Described and composite States reserve room for their
rows and children. Run `npm run examples -- state-description-panes`.
[State description panes](../examples/state-description-panes.json) · [PlantUML Change state rendering](https://plantuml.com/state-diagram) · [OMG UML 2.5.1 §14.2.4.4](https://www.omg.org/spec/UML/2.5.1/PDF)

For compact State source, use `hide empty description` or
`show empty description` to select the pane policy. Write a local
`frame` with a multiline brace body to group States visually. State
endpoints inside the frame keep their Transition roles. Run
`npm run examples -- state-frame-source`.
[State frame source](../examples/state-frame-source.ink) · [PlantUML Mainframe and frame](https://plantuml.com/state-diagram)

In native Class or Object syntax, give each `package` a brace body.
Use multiline braces for visual `component` and `artifact` scopes.
A multiline Package can also contain ordinary typed Component or
Artifact declarations in the corresponding description reader. Run
`npm run examples -- mixed-package-scopes`.
[Mixed Package scopes](../examples/mixed-package-scopes.ink) · [PlantUML Packages and nested elements](https://plantuml.com/deployment-diagram)

Set `style.packageStyle` on Package nodes to choose alternate measured
stencils with the same ownership and Dependency ends. Set
`style.packageFrame: false` to omit the frame and its caption while
keeping its children and measured connection bounds.
[Package views](package-stencil-views.md)
In compact source, use a single shape label such as `<<Folder>>`
to choose the Package stencil and hide that label’s caption. [Compact hidden frames](package-stencil-views.md#hide-compact-package-frames)
cover the legacy `artifact`, `storage`, and `agent` defaults.

Component, Deployment and Use Case compact source also accept named
outer heads. A bare `-->` in Component and Deployment source gives a
Dependency with a solid shaft. A plain triangle in Use Case source
gives a Generalization. A plain triangle in Deployment source stays on
the written end as a glyph. Run `npm run examples -- description-outer-views`.
[Component outer views](../examples/description-outer-views.ink) · [PlantUML Component](https://plantuml.com/component-diagram) · [PlantUML Use Case](https://plantuml.com/use-case-diagram)

Use `endNotation.source` and `endNotation.target` to name endpoint
glyphs independently. The SDK exports the accepted names as
`associationEndNotations`. An explicit glyph takes precedence over
navigation on its own end. Clockwise and counterclockwise half arrows
follow the route at each tip. Activity control and object flows accept
filled, notched and half arrows.
Run `npm run examples -- graph-named-ends graph-extended-ends`.
[Graph named ends](../examples/graph-named-ends.json) · [Graph extended ends](../examples/graph-extended-ends.json) · [PlantUML description arrow heads](https://plantuml.com/deployment-diagram)

On a structural connection or instance link, use `interfaces.source`,
`interfaces.middle` and `interfaces.target` to place compact interface
glyphs. The ends accept `provided`, `required` and `assembly`. The
middle accepts `provided`, `assembly-left`, `assembly-right` and
`assembly-both`. The glyphs reserve space along the existing route and
the model keeps the connection's endpoint IDs. Run
`npm run examples -- compact-interface-views`.
[Compact interface views](../examples/compact-interface-views.json) · [OMG UML 2.5.1 §§10.4.4 and 11.2.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Compact source uses `0` for a provided interface, `)` at the source or
`(` at the target for a required socket, and `0)` or `(0` for an
end assembly. A middle `-0-`, `-(0-`, `-0)-` or `-(0)-` selects
the corresponding symbol between the shaft runs. One outer glyph can
still appear at each free end. Object source retains instance links.
Run `npm run examples -- compact-interface-source`.
[Compact interface source](../examples/compact-interface-source.ink) · [PlantUML circle arrows](https://plantuml.com/deployment-diagram)

Use `interfaces.fills.source`, `interfaces.fills.middle` or
`interfaces.fills.target` to paint a provided or assembly ball. Each
position accepts a `background`, a `fill` pattern, or `fill: "none"`.
Socket outlines follow the relationship color. Run
`npm run examples -- compact-interface-fills`.
[Compact interface fills](../examples/compact-interface-fills.json)

For JSON and builders, set `layout.direction` and `layout.length` on
a relationship to request greater separation along the graph's rank
axis. Lengths 1 and 2 use the ordinary measured gap. Lengths 3 through
8000 add logical `spacing` units, subject to existing space for measured
captions, containment, and fixed lanes. Self-loops retain their normal
clearance. The model keeps the original endpoints in each direction.
Run `npm run examples -- graph-logical-length`.
[Logical relationship lengths](../examples/graph-logical-length.json)

In compact Class and Object source, `#`, `+`, `x`, `^` and the outward
braces name square, circled-plus, cross, triangle and crow-foot ends. A
compound such as `Archive ^--* Inspector` preserves the written order.
Simple inheritance, realization and whole-part arrows retain their
semantic roles. A dot in a mixed shaft requests the dashed default.
Count the shaft characters on both sides of any style options to find
the logical length. Run `npm run examples -- class-compound-endpoints`.
[Class compound endpoints](../examples/class-compound-endpoints.ink) · [PlantUML Class relationship syntax](https://plantuml.com/class-diagram)

Use an `Arrow` block in compact CSS to paint relationship shafts and
captions. Nest it under `classDiagram` for the Class, Package, Profile
and Composite Structure scope. An unqualified `Arrow` supplies shared
defaults for graph relationships and Sequence messages.
Run `npm run examples -- graph-arrow-css`.
[Class Arrow stylesheet](../examples/graph-arrow-css.ink) · [PlantUML style selectors](https://plantuml.com/style-evolution)

The SDK exposes `parseBackgroundPaint` for scalar colors and two-stop
gradients, `parseTextColor` for foreground choices, and `resolveTextColor`
for a selected background. `PaintError` includes the offset of an invalid
gradient stop. Use `ColorSchema` to validate canonical CSS literals.
Run `node examples/paint-values.mjs` after building.
[SDK paint example](../examples/paint-values.mjs) · [PlantUML color forms](https://plantuml.com/color)

Use `type: "object"` with `kind: "object"` nodes for Object diagrams.
Give the instance a stable ID and optional label such as `cart : Cart`.
Write slot captions in `attributes` and connect ordinary instances by `link`.
Use an object node with `objectNotation: "json"` and an ordered `jsonData`
tree to display data alongside a Class or Object diagram. Connect to the
node ID. In compact text, use `json Payload {"count":1}` or a quoted
heading followed by `as Payload`. [JSON data authoring and examples](json-data.md)

Author a Package scope with a `kind: "package"` node and use its ID as the
children's `parent`. Parent IDs must name packages and form an acyclic tree.
The builder exposes `package(id)` and `within(id, callback)`.

Use `interface`, `enum` and `datatype` to declare additional classifiers
inside Class and Package text. An Interface can define operation signatures.
Use `..|>` to draw a realization from an implementing classifier.

Declare a component with `kind: "component"`. Give a child its containing
component's ID as `parent`. In a Component diagram, a Dependency uses the
client as `from` and the supplier as `to`. The optional `style.componentStyle`
sets the drawing convention independently of the relationship.

Use `component ID` or `[Display name] as ID` for components in compact text.
A plain shaft between components expresses a connector. Both `-->` and
`..>` express a dependency, with solid and dashed shafts respectively.
Place `skinparam componentStyle uml1` or `skinparam componentStyle rectangle`
before the first component declaration or reference. UML2 is the default.
The equivalent multiline `skinparam component` block uses `Style` as its
property. Later settings report a warning. Use canonical JSON or the builder
to choose the drawing convention for each component individually.

Use node kinds `provided-interface` and `required-interface` for named ball
and socket views. A `connector` draws a stem from the component to the symbol.
On a Class diagram, an `interface` node can choose `interfaceNotation: "circle"`.
Incoming realization edges then draw a solid stem while retaining their
canonical realization kind. The notation follows UML 2.5.1 §§10.4.4 and 11.6.4.

In Component text, declare a provided interface with `interface ID` or
`() "Display name" as ID`. A solid `-` shaft draws its stem. In Class text,
`()` declares a named circle and preserves the written realization arrow.
Keep operation or attribute rows in a rectangular Class Interface view.

Use `type: "composite-structure"` to draw how a structured classifier's roles
connect. Set a `part` node's `parent` to its containing class, component or
part. Write the role and its type in the caption, for example
`scanner: BarcodeReader`. Use `connector` for a link between roles and
`delegation` for an explicit boundary-to-role delegation. The builder's
default `connect()` kind in Composite Structure is `connector`.

Declare an owned port in a class, component or part's `ports` array. Give the
port an `id`, optional `label` and a side of `north`, `east`, `south` or `west`.
The default is `east`. Reference the port as `nodeId.portId` on connectors or
delegations. This draws a square on the owner's boundary under UML 2.5.1
§11.3.4. See the [compound port example](../examples/composite-ports.json).
The display uses the ID for an omitted label. Use an empty label to suppress
the caption, or [set its font and other text properties](font-snapshots.md#port-captions).

Use `ports[].style` or a `port` style rule to set the boundary square's fill
and outline. An inline style can choose a background, an outline color or
gradient, a width, and a pattern. Use `fill: "none"` for an empty interior
and `width: 0` to clear the outline. Caption color comes from `style.text`.
Run `npm run examples -- painted-ports` to see both drawing styles.
[Painted ports](../examples/painted-ports.json) · [SVG 2, Fill and stroke properties](https://www.w3.org/TR/SVG2/painting.html#FillProperties)

In compact Component or Deployment source, write `port`, `portin` or
`portout` inside the owning block. `portin` uses the west boundary. Use
`portout "Released crate" as dispatch` to choose a caption and source
alias separately. Connect to `dispatch` in source. The compiler resolves
it to the owner-local endpoint in JSON. Try the
[Component example](../examples/component-owned-ports.ink) or
[Deployment example](../examples/deployment-owned-ports.ink).
[PlantUML Deployment, Port](https://plantuml.com/deployment-diagram#76402ab93d6541bf)

Put `FontSize`, `FontColor` and `FontStyle` inside a `port` selector to
style its caption. Use `componentDiagram { port { … } }` for Component
and Deployment scope. Applicable defaults and port-specific declarations
apply in source order. [PlantUML Style, Properties that can be styled](https://plantuml.com/style-evolution)

Set `BackgroundColor` and `LineColor` in the `port` selector to paint
all three kinds of port squares. The [source paint example](../examples/compact-painted-ports.ink)
uses a two-stop fill and a separate outline. Canonical JSON also supports
custom outline width and dash patterns. Run `npm run examples -- compact-painted-ports`.
[PlantUML Colors, Color gradient](https://plantuml.com/color)

Use `#COLOR` or `#back:COLOR;line:COLOR` on a port declaration to
override the corresponding CSS paint fields. Use one leading `#` for
the entire paint expression. Reopening the port with the same keyword
replaces its inline paint. Run `npm run examples -- inline-painted-ports`.
[Inline painted ports](../examples/inline-painted-ports.ink)

Add `$inbound` tags and `<<Routing>>` stereotype names after the port
name or alias and before inline paint. Tags accumulate when an alias is
reopened. An explicit stereotype group replaces the previous groups.
JSON and builder port rules can select a stereotype using
`{ "target": "port", "stereotype": "Routing" }`. The port caption still
comes from the name or display label. Run `npm run examples -- port-metadata`.
[Port metadata](../examples/port-metadata.ink) · [PlantUML tagged elements](https://plantuml.com/class-diagram)

Use a nested selector such as `port { .Routing { LineColor navy } }`
to select a source stereotype. When two matching stereotype rules set the
same property, the first stereotype on the port takes precedence. Run
`npm run examples -- port-stereotype-styles` to see the two styled ports.
[Stereotype styles](../examples/port-stereotype-styles.ink) · [PlantUML custom style targets](https://plantuml.com/style-evolution)

A canonical port can carry `styleClasses`, matched exactly by a
`target: "port"` rule with `selector.styleClass`. Use classes for reusable
paint and caption settings. The port label, stereotype selectors and
connector endpoint keep their own fields. Run
`npm run examples -- canonical-port-classes`.
[Canonical port class example](../examples/canonical-port-classes.json)

Put `link: { href, tooltip }` on a canonical port to make its square
and caption clickable. A `tooltip` alone adds hover text. An inline
caption link keeps its own destination. For a relative `href`, an
explicit `baseUrl` is prepended literally. Run
`npm run examples -- linked-ports` to see both drawing styles.
[Linked ports](../examples/linked-ports.json) · [SVG 2, Outgoing links](https://www.w3.org/TR/SVG2/linking.html#Links)

In compact source, a `[[URL]]` suffix on a port declaration or
`url for ALIAS is [[URL]]` emits a compatibility warning. Put a link
inside the quoted caption when it needs a clickable destination.
Run `npm run examples -- port-source-urls` to try both forms.
[Source port URLs](../examples/port-source-urls.ink) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

Set diagram-wide `linkOptions.topUrl` for relative destinations and
`linkOptions.target` for their SVG browsing context. A port's explicit
`baseUrl` overrides the diagram prefix. Use an empty `baseUrl` to keep
a fragment in the current document. `color` and `underline` style
inline links. Use a number from 0 through 20 for a specific underline
width, or `false` to clear it. Run `npm run examples -- hyperlink-options`.
[Hyperlink options](../examples/hyperlink-options.json) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

Set `TextStyle.hyperlinkDash` to two through sixteen nonnegative dash and
gap lengths, measured in SVG units. An odd list repeats, and an empty or
all-zero list renders solid. Set `hyperlinkUnderline` to choose the stroke
width. Class static member and Object instance underlines remain solid
when inline links use dashes or their link underline is switched off.
Run `npm run examples -- hyperlink-dash`.
[Depot batch links](../examples/hyperlink-dash.json) · [SVG 2 §13.5.6](https://www.w3.org/TR/SVG2/painting.html#StrokeDashing)

In compact stylesheets, use `HyperlinkUnderlineThickness` and
`HyperlinkUnderlineStyle` on arrow labels and document captions.
A positive thickness selects the linked stroke width. Zero clears the
stroke, and a value such as `5-2` uses a five-unit dash and two-unit gap.
For Class header and member captions, set the canonical text style.
Run `npm run examples -- source-link-decoration`.
[Freight receipt example](../examples/source-link-decoration.ink) · [PlantUML style syntax](https://plantuml.com/style-evolution)

Use `root` to include document captions in an underline style, or
`element` for inherited drawing text such as arrow labels. Put a global
`skinparam hyperlinkUnderline` before or after an ordinary stylesheet
declaration to choose which width takes effect. A later skin width
keeps the CSS dash pattern. Run `npm run examples -- root-link-decoration`.
[Gate receipt example](../examples/root-link-decoration.ink) · [PlantUML link settings](https://plantuml.com/link)

Write `skinparam hyperlinkColor<<review>>` or
`skinparam hyperlinkUnderline<<review>>` for a stereotype-qualified
Class or Object caption. Matching ignores case, and ordinary link
settings still apply to other captions. Run
`npm run examples -- qualified-link-skin`.
[Counter guide example](../examples/qualified-link-skin.ink) · [PlantUML stereotype-qualified parameters](https://plantuml.com/skinparam)

Compact source accepts the root `skinparam svgLinkTarget`,
`hyperlinkColor`, and `hyperlinkUnderline` settings. Set the
underline to `false` to clear it while keeping the inline destination.
Run `npm run examples -- source-link-options`.
[Source hyperlink settings](../examples/source-link-options.ink) · [PlantUML hyperlink skin parameters](https://plantuml.com/link) · [PlantUML SVG skin parameters](https://plantuml.com/svg)

Set `skinparam topurl` before the first diagram-scoped link to give
relative owner links a shared prefix. The first diagram-scoped clause
captures the prefix in effect at that point. Inline captions use the
final diagram-wide prefix. Run `npm run examples -- source-link-prefixes`
to see both prefixes in the same drawing.
The PlantUML 1.2026.8 SVG for this example uses the first prefix on all
five links.
[Source hyperlink prefixes](../examples/source-link-prefixes.ink) · [PlantUML topurl](https://plantuml.com/link)

Use the same canonical `link` field on a graph node or relationship.
A node link covers its drawing. A relationship link covers its route
and captions. Inline captions can contain their own links, including
inside a linked frame. Run `npm run examples -- linked-class-view` to
try Class and Package links together with a linked association.
[Linked Class view](../examples/linked-class-view.json)

Put `link` on a typed Class attribute, operation, or Object slot to link
its caption. Wrapped lines share the member destination. Visibility icons
stay with the classifier, and inline caption links keep their own destinations.
Run `npm run examples -- linked-class-members`.
[Linked Class members](../examples/linked-class-members.json) · [PlantUML links in class diagrams](https://plantuml.com/link)

Put `[[[URL]]]` at the end of a compact Class field or method, or an
Object slot. Write `[[[URL{Tooltip}]]]` for a destination and tooltip,
or `[[[{Tooltip}]]]` for hover text. Two-bracket links within captions
can still open separate destinations. Relative member URLs keep their
authored form when `skinparam topurl` sets the diagram-wide prefix.
Run `npm run examples -- class-member-urls`.
[Compact member URLs](../examples/class-member-urls.ink) · [PlantUML links in class diagrams](https://plantuml.com/link)

In compact graph source, use `url of NAME is [[URL]]` after declaring
or referencing the node. `url for` is equivalent. Use the declared alias
when the display caption and identity differ. A later directive updates
the link. Use `[[{Tooltip}]]` for a hover hint. Run
`npm run examples -- class-url-directives`.
[Class URL directives](../examples/class-url-directives.ink) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

Put a whole-element `[[URL]]` after its name or alias, before the
member body. A quoted label can contain a separate inline link.
Class stereotype groups can accompany a whole-element link. Run
`npm run examples -- class-url-suffixes`.
[Class URL suffixes](../examples/class-url-suffixes.ink)

For a whole-relationship link, put `[[URL]]` after the second
endpoint and before the caption's colon. Put an inline link after
the colon to link individual caption words. Class and Object use
the native relationship suffix. Other structural readers emit an
extension warning for that suffix. Run
`npm run examples -- relationship-url-suffixes`.
[Relationship URL suffixes](../examples/relationship-url-suffixes.ink) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

In a canonical Sequence view, use `link` on a participant to link its
header and footbox. A message link covers the route and its caption.
Use independent inline links for particular caption words. Run
`npm run examples -- linked-sequence-view` for an example.
[Linked Sequence view](../examples/linked-sequence-view.json) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

Set `link` on a canonical Sequence `reference` to make the measured
`ref` frame clickable. The builder accepts it in the third argument to
`reference(over, label, { link })`. Inline links within the frame can
open other destinations. Run `npm run examples -- linked-sequence-references`.
[Linked Sequence references](../examples/linked-sequence-references.json) · [OMG UML 2.5.1, §17.7.4](https://www.omg.org/spec/UML/2.5.1/PDF)

In compact Sequence source, place `[[URL]]` after the participant list
in `ref over`. A colon starts an inline caption. A header without a
colon reads through `end ref`. Repeated URL clauses keep the first
destination and emit a warning. Run `npm run examples -- sequence-reference-urls`.
PlantUML 1.2026.8 exposes the inline caption destination in its SVG for
this example.
[Compact reference URLs](../examples/sequence-reference-urls.ink) · [PlantUML Sequence reference frames](https://plantuml.com/sequence-diagram) · [PlantUML hyperlink clause format](https://plantuml.com/link)

Compact Sequence source accepts a participant URL after its name or
alias. Use `url of NAME is [[URL]]` to update an already introduced
participant. A later declaration moves the existing lifeline and retains
its first declaration's metadata. Run
`npm run examples -- sequence-participant-urls`.
[Sequence participant URLs](../examples/sequence-participant-urls.ink) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

Put a whole-message `[[URL]]` after the second endpoint and before the
caption's colon. A message can also carry its own tooltip and inline
caption links. Run `npm run examples -- sequence-message-urls`.
PlantUML 1.2026.8 accepts the message URL spelling and exposes the inline
caption link in its SVG for this example.
[Sequence message URLs](../examples/sequence-message-urls.ink) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

Use `assembly` with the provider as `from` and the consumer as `to`.
The builder spells this `assemble(provider, consumer)`. Between components,
classes or parts, the ball and socket appear on the route. With explicitly
named ball and socket nodes, the assembly retains each symbol's identity.
Try the [assembly example](../examples/component-assembly.json).

Use `type: "deployment"` for artifacts, devices and execution environments.
For example, set an artifact's `parent` to the execution environment that
hosts it. A device or execution environment can own ports. Draw a channel
between devices with an `association`. See the [deployment example](../examples/deployment.json).

In compact Deployment text, `node ID` declares a device. Add the exact
`<<executionEnvironment>>` keyword after the name to declare an execution
environment. Use braces to nest `node` and `artifact` declarations.
Use `diagram deployment` when an empty scope is written with `{}` inline.
The equivalent [text deployment example](../examples/deployment.ink) shows
quoted labels with aliases and ordinary association and dependency shafts.

For a resolved deployment, use a `dependency` with
`implementationBinding: { "kind": "deployment" }`, from an Artifact to a
Device or ExecutionEnvironment. A Manifestation uses `kind: "implementation"`
inside the binding and targets a supported PackageableElement. Use
`deploy(artifact, location)` or `implementArtifact(artifact, element)` in a
builder. Placement through `parent` and captions such as `«deploy»` are
independent of these bindings. Omit `label` for the conventional keyword.

For a Use Case diagram, declare `actor`, `usecase` and optionally a `system`
boundary. Put a use case within the subject by setting its `parent`. Use
`association` for actor participation, `include` from the base to the
included use case, and `extend` from the extending use case to the base.
An Extend can carry a `guard` such as `code rejected`. See the
[parcel pickup example](../examples/use-case.json).

In compact text, declare a use case with `usecase` or parentheses, and an
actor with `actor` or colons. Use a `rectangle` scope for the subject.
`Base ..> Required : <<include>>` and `Extra ..> Base : <<extend>>`
select the named relationships when both endpoints are use cases. The
[compact parcel locker example](../examples/use-case.ink) shows both forms.

Use `type: "flowchart"` for an ordered process with decisions. Set each
`control-flow` edge's `from` and `to` to the source and destination IDs.
Add a `guard` on a branch to display its condition. The builder's default
`connect()` relation in a Flowchart is `control-flow`. Run the
[barcode example](../examples/flowchart.json) with `npm run examples -- flowchart`.

`diagram flowchart` selects the compact workflow reader. Put each action
between `:` and `;` and use `start`, `stop` or `end` for terminators. An
arrow caption such as `-> accepted;` goes on the next connection. Try the
[package registration example](../examples/flowchart.ink) with
`npm run examples -- flowchart-text`.

For UML Activities, use `type: "activity"`, `action` and `object-node`.
Connect an object node with `object-flow`. Use `initial` to start the
activity, `final` to finish it, and `flow-final` to terminate one flow.
Try the [parcel preparation example](../examples/activity.json) and see
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF), §§15.3.4 and 15.4.4.

For compact Activity text, `:Do something;` declares an action. Use `start`
for the initial node, `stop` for the activity final, and `end` for the flow
final. An explicit `diagram activity` line can name the reader. Try the
[compact pickup example](../examples/activity.ink).

Use `if (Condition?) then (yes)`, `else (no)` and `endif` for a conditional
in Activity or Flowchart text. Omitted branch labels retain their logical
guards and hide the captions. A terminated branch has no continuation.
See the [pickup decision example](../examples/activity-conditional.ink).

Use `type: "state"` for initial and final vertices and named `state` nodes.
Put substates within a compound state using `parent`. A `transition` retains
its source, destination, optional `trigger`, `guard`, and `effect`. Use
`body` for displayed entry, do and exit behavior captions. The
[locker state machine](../examples/state.json) shows cross-scope transitions.

Use State node kinds `choice`, `junction`, `history`, `deep-history`,
`entry-point`, `exit-point`, and `terminate` for their distinct UML
pseudostate glyphs. Each transition retains its explicit endpoints.
[Locker pseudostates](../examples/state-pseudostates.json)


In compact State text, use `state`, braces for a compound state and `[*]`
as a transition endpoint. On the source side it selects the scope's
initial vertex, and on the destination side it selects its final vertex.
Use `trigger [guard] / effect` as the transition's caption. Try the
[compact locker state machine](../examples/state.ink).

[Empty workflow positions](workflow-anchors.md) use `flowAnchors` in JSON or
`.flowAnchor(id, options)` in builders. Use authored node and anchor IDs to
express placement order. Workflow edges still connect the real vertices.
Use `flowJumps` or `.flowJump(from, to, options)` to draw a transfer. Supply
an existing flow ID as `edge` to bind it to the real continuation.
In compact Activity or Flowchart, use `label NAME` and `goto NAME`.
Names are unquoted and case sensitive.
[While loops](workflow-loops.md) use `while (condition) is (body)`,
`endwhile (exit)` and `break`.
Use `outgoingLabel` on a decision for a caption without a target.
Use `repeat` and `repeat while (condition) is (return) not (exit)`
for a loop tested after its body.
Use `-[OPTIONS]-> caption` on the repeat closer to paint its return.
Put `backward:Action;` directly in either loop for a return step.

[Signal and event actions](workflow-actions.md) use `actionType` with

Group existing fallback decisions in `conditionalChains`. Each pair
needs its own ControlFlow. [Conditional workflow chains](workflow-conditional-chains.md)
Set a Decision's `style.conditionStyle` to `diamond` for a caption above
and beside its small diamond. Set `style.mergeStyle` to `hline` or `wire`
for a convergence line. Guards stay on the corresponding edges. Compact
Activity uses `skinparam conditionStyle` and `ConditionEndStyle`.
[Condition views](workflow-condition-views.md)
For classic Activity source, use `(*) --> "Action" as action` and
`action --> (*)`. A leading arrow continues from the preceding receiver.
Unicode, dotted and numeric aliases retain their literal names.
Repeat a bar code such as `===ready===` to connect several classic transitions.
In classic branches, each `else` starts from its decision. Use a named
action as a shared continuation and connect it explicitly from each arm.
Use `partition "Name" {` and `}` to group classic endpoints. A later
reference keeps the endpoint in its first scope.
For classic attached notes, use `note left/right/top/bottom` and a
colon caption or physical rows ending with `end note`.
[Classic Activity source](legacy-activity-source.md)



Set `parent` on actions in [local workflow containers](workflow-local-containers.md).
Use `fork again` or `split again` for another [parallel workflow branch](workflow-parallel-branches.md).
Use `.connector(id, caption, options)` or `.synchronization(id, options)`
to create a workflow control vertex before connecting its ID.
[Workflow builder controls](workflow-parallel-branches.md#build-connector-circles-and-synchronization-bars)

Use `(A)` for a connector circle and `detach` or `kill` to end the active branch in place.

`send-signal`, `accept-event`, or `accept-time-event`. Use
`objectNodeNotation: "signal"` on an ObjectNode and connect it with
`object-flow` edges.
Use `activityShape` for generic workflow stencils. In compact source,
put the stencil after the terminating semicolon, as in `:Check; <<procedure>>`.
For one action per line, start each list row with `-` or `*`.

## Interaction Overview

Use `type: "interaction-overview"` with `interaction` nodes to reference
named interactions. Control-flow edges connect those frames to decisions,
merges, and initial or final vertices. Attach a `guard` to a branch when
it has a condition. The
[reservation example](../examples/interaction-overview.json) includes a retry
loop. Render it with `npm run examples -- interaction-overview`.

## Communication

Use `type: communication` with objects, actors or components as collaborators.
A `message` edge uses `from` for the sender and `to` for the receiver. Add a
`sequence` string for the nesting and recurrence prefix. For example, `1.10b[available]`
keeps its exact spelling. `diagram('communication').connect(a, b)` creates an
unmarked `link`. An explicit `message` adds a direction arrow.

Run `npm run examples -- communication` for the
[hold request](../examples/communication.json).

## Profile definitions

Use `type: profile` with `stereotype` and `metaclass` nodes. Declare each
candidate base role with an `extension` from the stereotype to the metaclass.
Put tagged properties in the stereotype's `attributes` compartment. A Profile
diagram shows declarations. Native stereotype application and effective role
selection use the semantic model.

Run `npm run examples -- profile` for the
[audit vocabulary](../examples/profile.json).

## Timing diagrams

Set `type: timing`, a `duration` and one or more `tracks`. The default window
starts at zero. Set `startTime` for another origin and `unit` for the ruler
caption. A categorical track declares its `states`, `initial` value, and ordered
`changes` with absolute `at` coordinates. At a change, the new value takes effect
at the coordinate itself. Zero duration gives a snapshot.

In compact source, declare a track with a quoted caption and an alias, such as
`robust "Door sensor" as door`. Follow a cursor such as `@-2.5` or `@8` with
`door is Open`. A bare assignment before the first cursor supplies the starting
value and a separate pre-time trace. Add `door has Closed, Open` to fix the row
order, or use `door has "Door open" as Open` for a display alias. The earliest and
latest cursors bound the window unless you provide an explicit `duration`. An
explicit duration starts at zero when all coordinates are nonnegative.
Run `npm run examples -- timing-categorical` for the
[cold storage monitor](../examples/timing-categorical.ink).

Use `@+2` to advance the shared cursor or `@4 as :handoff` to name a point.
`@:handoff+1.5` resolves an offset from that point. To write by track, select
one with `@door` and then write a coordinate assignment such as `0 is Closed`
or `+2 is Open`. Track selection leaves the current time where it was.
`manual time-axis` displays the authored points and anchor names.
`hide time-axis` omits the ruler. Run `npm run examples -- timing-anchors`
for the [backup pump handoff](../examples/timing-anchors.ink).

Point annotations use `{ "track": "id", "at": 3 }` endpoints. Use `messages` for
cross-track arrows and `constraints` for duration captions. Run
`npm run examples -- timing` for the [elevator timeline](../examples/timing.json).

In compact source, `gate -> inspect@+1.5 : Check reset` sends a message from
the current time to an offset on another track. For a duration on one track,
write `gate@0 <-> @+8 : Reset window`. The second point in this constraint is
eight units after its first point. A message uses the shared cursor for each
relative endpoint. Both commands leave the shared cursor where it was.
Run `npm run examples -- timing-handoff` for the
[interlock handoff](../examples/timing-handoff.ink).

Add a point note with `note bottom of alarm : Check inlet`. A multiline note
starts with `note top of alarm` or `note bottom of alarm` and closes with
`end note`. Add a plain caption after an assignment, as in
`alarm is Cleared : Resume cooling`. For a state containing a colon, put the
state in quotes. Run `npm run examples -- timing-inspection` for the
[cooling inspection](../examples/timing-inspection.ink).

Use `highlight :start to :stable #aliceblue : Pressure rise` to mark a period.
For independent fill and boundary colors, use `#back:aliceblue;line:steelblue`.
In JSON use `highlights` with `from`, `to`, and optional `label` and `style`.
Run `npm run examples -- timing-windows` for the
[pump acceptance windows](../examples/timing-windows.ink).

`scale 5 as 70 pixels` assigns 70 plot pixels to five timing units and
places automatic ruler ticks every five units from the window start.
The export sizing directive `scale 1.5` still scales the finished diagram.
Run `npm run examples -- timing-scale` for the
[bearing test phase](../examples/timing-scale.ink).

Use `concise` for pointed cells or `rectangle` for rectangular cells on one
band. Use `robust` to give each state its own row. For concise and rectangle
tracks, `{-}` leaves a dashed gap and `{hidden}` leaves the interval clear.
Explicit state catalogs apply to robust tracks. Run
`npm run examples -- timing-ribbons` for the
[command queue handoff](../examples/timing-ribbons.ink).

Use `binary "Door input" as door` for a two-level signal and write `door is high`
or `door is 1` to set its upper level. `low` and `0` set its lower level.
Select a binary track explicitly with `@door` before using participant-oriented
time assignments. Use canonical JSON gap or hidden values when the signal
was unobserved. Run `npm run examples -- timing-binary` for the
[cabinet switch readings](../examples/timing-binary.ink).

Write `gate is {Moving,Open}` when an observation leaves two possibilities.
A robust or binary track draws this ambiguity between its state rows. A
concise or rectangle cell uses the first name as its display label and
retains both alternatives. In JSON use `{ "kind": "ambiguous", "states":
["Moving", "Open"] }` and supply an optional `label` for the ribbon caption.
Run `npm run examples -- timing-uncertainty` for the
[startup observations](../examples/timing-uncertainty.ink).

Color a concise or rectangle interval with `#back:lightcyan;line:navy|teal`.
Keep a caption after the paint, for example `: Compare motor current`.
A robust uncertainty band can take a fill color after the brace pair.
Run `npm run examples -- timing-paints` for the
[changeover indicators](../examples/timing-paints.ink).

Use `analog "Temperature" between -10 and 30 as sensor` for signed numeric
samples. `sensor is 20` supplies a numeric setpoint. The trace interpolates
between numeric samples. `sensor ticks num on multiple 10` sets amplitude
ticks and `sensor is 150 pixels height` sets the track height.
Run `npm run examples -- timing-analog` for the
[chamber temperature check](../examples/timing-analog.ink).

For a periodic clock in JSON or a builder, set `mode: "clock"` and provide
a `clock` configuration with `period` and optional `pulse`, `offset` and
`startsAt`. The default pulse is half a period. The clock is low before its
onset. For dense clocks, the renderer draws an envelope and `clockValueAt`
still queries the level at an exact time. Run `npm run examples -- timing-periodic`
for the [sampling clocks](../examples/timing-periodic.json).

Write one `<<style>>` qualifier on a compact signal declaration to
select its appearance. For a clock, place it after the full period,
pulse and offset configuration. A final `#color` paints the panel of a
robust, concise or rectangle track. The panel and signal style remain
separate canonical fields. [Timing signal paint](timing-signal-paint.md)

For a styled point note, write `note top of Track <<review>> : caption`
and select the class in a `timingDiagram` note rule.
[Timing note styles](timing-note-styles.md)

Compact source declares `clock "Sample clock" as sample with period 4 pulse 1 offset 2`.
A cursor such as `@sample*3` means 12 time units from zero. The offset places
the clock waveform. The default source pulse is half the period, including
when the source spells `pulse 0`. Run `npm run examples -- timing-clock` for the
[conveyor sampling cycles](../examples/timing-clock.ink).

Use `@1:02:03` for elapsed hours, minutes and seconds. Offsets and other
coordinates then use seconds. The ruler formats elapsed labels, and
named manual ticks retain their authored names. In JSON set
`timeFormat: { "kind": "clock" }`. Run `npm run examples -- timing-elapsed`
for the [extraction cycle](../examples/timing-elapsed.ink).

Use `@2024/02/29` for a UTC calendar day and `use date format "EEE yyyy-MM-dd"`
to select ruler captions. The default calendar display is `MM/dd`.
Relative offsets use seconds. Named manual ticks retain their labels.
Run `npm run examples -- timing-calendar` for the
[pump seal observation week](../examples/timing-calendar.ink).

Set `timeFormat.timeZone` on a JSON date ruler to show an explicit IANA
zone. For text use `{ runtime: { timeZone: 'America/New_York' } }`
with `parseText`, or pass `--time-zone America/New_York` on the CLI.
The time zone affects captions while coordinates stay in UTC. Timing
date captions use English names. Run `npm run examples -- timing-display-zone`
for the [overnight inspection](../examples/timing-display-zone.json).

For a Class, Interface, Enumeration or DataType box, use
`templateParameters` for ordered display labels. Set `templateDisplay` to
`inline` to attach the signature to the name. A node can override the
diagram's default. Use `templateCaption` when the labels need custom
punctuation or line breaks. See the [template example](../examples/class-template.json).

For a native UML 2.5.1 Class workspace, use `showTemplates: true` to
derive signature and binding captions from native references. Use
`showOperations: true` for effective Operation parameter and return
Types. See [rendering native templates](semantic-resources.md#show-formal-parameters-and-bound-types).

For native Property and Parameter defaults, pass `showMemberValues: true`.
Use `showOperations: true` for Parameter rows and `showInheritedMembers: true`
for inherited defaults. Prefer an explicit qualified Type for a custom
default domain. See [Property and Parameter defaults](semantic-resources.md#show-property-and-parameter-defaults).

An AssociationClass uses an `association-class` node for its member box.
For a binary Association, set the edge's `associationClass` field to the
box ID. Put the box and both classifiers in the same visual scope. For an
explicit Association diamond, add an `association-class-binding` edge from
the box to the diamond. Keep end role and multiplicity fields on the
Association path or legs. See [the enrolment example](../examples/association-class.json).

Use `associationAttachment: { node: 'Record' }` on a Class or Object
relationship to attach a displayed box while preserving the box kind and
both relationship ends. [Relationship box example](association-boxes.md)

For a qualified association, put ordered `sourceQualifiers` or
`targetQualifiers` on the edge. Each row has a name and may have a type
and multiplicity. For display-only qualifier text, supply
`sourceQualifierLabel` or `targetQualifierLabel`. The box attaches at the end
that owns the qualifier. See [route lookup](../examples/association-qualifiers.json).
In compact Class or Object source, write `Depot [bay: BayCode] -r-> Route`.
The bracketed caption stays on its owning end when the arrow is reversed.
Use a space on each side of a bracketed caption and add a bracketed caption
before the second endpoint to qualify both ends. Run
`npm run examples -- association-qualifiers-source`.
[PlantUML Class Diagram, Qualified associations](https://plantuml.com/class-diagram#fbeb2067fcf011c5)
Use `sourceQualifierTextStyle` or `targetQualifierTextStyle` to override a
qualifier's typography. A `qualifier` rule can select the owning Classifier
by ID or stereotype. [Runnable qualifier typography example](font-snapshots.md#style-association-qualifiers)

### Activity fork and join

Use `kind: "fork"` to split a flow and `kind: "join"` to combine flows.
Give every flow its own `from` and `to` IDs. The shared bar glyph turns across
the diagram's flow direction. See the
[parcel verification example](../examples/activity-fork-join.json).

### Activity swimlanes

List lane IDs in `swimlanes` in their intended order. Use a root node with
`kind: "swimlane"` for each lane and set `parent` on each workflow node.
In the builder, call `swimlane(id, label)` and use `within(id, callback)`
to add the members. Down and up diagrams use columns. Right and left
diagrams use rows. See the [parcel handoff example](../examples/activity-swimlanes.json).
Give a local group or partition a lane parent and use `within` again to nest actions.
See the [nested lane example](workflow-nested-swimlanes.md).
For a comment outside arranged workflow lanes, omit `parent` and use
`attachment.of` with a lane, slice or action ID, or use
`attachment.edge` with a named relationship.
Set `parent` to keep a note inside a lane or partition even when its
attachment points to a different scope.
[External workflow notes](workflow-nested-swimlanes.md#comments-outside-the-lanes) · [Owned workflow notes](workflow-nested-swimlanes.md#comments-owned-by-another-lane-or-partition)
For compact Activity, place `note left: Caption` or `note right: Caption`
after an instruction. Use `end note` to close a multiline body.
[Compact workflow notes](workflow-nested-swimlanes.md#notes-in-compact-activity-and-flowchart) · [Colored note headers](workflow-nested-swimlanes.md#colored-note-headers) · [Reusable note style](workflow-nested-swimlanes.md#reuse-a-note-style) · [Stencil notes](workflow-actions.md#notes-on-workflow-stencils)


In compact Activity or Flowchart, select a lane with `|ops|` and add a caption with `|ops| Operations`.

### Colored Activity arrows

Use `-[#b62531,dashed;#365eaa,dotted]-> Review both copies;` to paint
two shafts on the next control-flow connector. A comma adds options to
one shaft. A semicolon inside the brackets starts another shaft.
`skinparam colorArrowSeparationSpace 7` sets their clear gap across the
sheet. A later arrow annotation or `link #COLOR` replaces the pending
caption and paint. Run `npm run examples -- activity-colored-arrows`.
[Activity colored arrows](../examples/activity-colored-arrows.ink) · [PlantUML Activity arrows](https://plantuml.com/activity-diagram-beta)

### State regions

Use `stateNotation` on a leaf State for pin, expansion or SDL receive
display. Compact State source accepts a single marker such as `<<inputPin>>`
or `<<sdlreceive>>` on the declaration. [State display stencils](state-display-stencils.md)

Use `[H]` or `[H*]` to bind a [History endpoint](state-history-endpoints.md)
to a shallow or deep pseudostate in its containing scope.

Give a compound State or machine frame explicit `region` children. Set
`regionLayout: "stacked"` or `regionLayout: "side-by-side"` on their parent.
The order of Region nodes controls placement. Put each vertex under its
Region using `parent`. Transition IDs still name the actual vertices.
[Locker regions](../examples/state-regions.json) · [Compact Region separators](state-regions.md)

### Native Interaction facts

Use qualified resource and element IDs for native Interaction, Lifeline,
Message and occurrence references. Send and receive refer to actual
MessageOccurrenceSpecifications. Preserve their order within the native
scope and store explicit GeneralOrdering where needed.
[Native Interaction guide](native-interaction.txt)

### Sequence message ends and lifetimes

Use `kind: "create"` or `kind: "destroy"` with a participant receiver.
Keep every occurrence of that instance inside its displayed lifetime.
An unknown sender can be `{kind: "found", side: "left"}`. An unknown
receiver can be `{kind: "lost", side: "right"}`. Use `kind: "boundary"`
to show a view connection. Set `short: true` to place an external end
near its known participant.
[Canonical Sequence example](../examples/sequence-message-ends.json)

In compact Sequence source, put `create Release` before the first
message received by `Release`. A left-facing arrow still creates the
participant at its head. The reader stores `lifecycle: "create"` on the
message and retains the arrow's own kind.
Run `npm run examples -- sequence-create-directive`.
[Sequence creation](../examples/sequence-create-directive.ink) · [PlantUML Sequence, Participant creation](https://plantuml.com/sequence-diagram) · [OMG UML 2.5.1, §17.4.4.1](https://www.omg.org/spec/UML/2.5.1/PDF)

Use `create queue "Release tray" as Tray` to declare a new participant
with its shape and caption. A shape-led create of an existing participant
retains its first presentation and emits a warning. Use `create Tray`
when the participant's presentation is already declared.
Run `npm run examples -- sequence-typed-create`.
[Shape-led Sequence creation](../examples/sequence-typed-create.ink) · [PlantUML Sequence, Participant creation](https://plantuml.com/sequence-diagram)

Use `create "Warehouse card" as Card <<submitted>> order 12` to give a
created participant a caption, alias, stereotype and order. A create
statement with just a name and URL can still create an existing declared
participant. Its first declared URL stays in effect.
Run `npm run examples -- sequence-created-aliases`.
[Created Sequence aliases](../examples/sequence-created-aliases.ink) · [PlantUML Sequence, Declaring participant and Participant creation](https://plantuml.com/sequence-diagram)

In Inkstick compact syntax, prefix an entire message with `create` or
`destroy` to set its canonical kind. Use `->` or `<-` and point the arrow
at the participant whose lifetime changes. For example, `create Tray <- Clerk`
creates `Tray`. Run `npm run examples -- sequence-lifetime-prefixes`.
[Lifetime message prefixes](../examples/sequence-lifetime-prefixes.ink) · [OMG UML 2.5.1, §17.4.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Put `**` or `!!` after the second endpoint to create or destroy the
participant at the arrowhead. The arrow keeps its own kind. An outgoing
boundary message with `!!` ends its known sender after the message. A
boundary `**` emits a warning. Use `create ID` on its own line before an
incoming boundary message to create the receiver.
Run `npm run examples -- sequence-lifetime-shortcuts`.
[Sequence lifetime shortcuts](../examples/sequence-lifetime-shortcuts.ink) · [PlantUML Sequence, Shortcut syntax for activation, deactivation, creation](https://plantuml.com/sequence-diagram)

Use `++` after a message endpoint to open an execution on the receiver.
Use `--` to close one execution on the sender. A boundary message uses
its single known participant. `--++` and `++--` perform their actions in
the written order. Run `npm run examples -- sequence-execution-shortcuts`.
[Sequence execution shortcuts](../examples/sequence-execution-shortcuts.ink) · [PlantUML Sequence, Shortcut syntax for activation, deactivation, creation](https://plantuml.com/sequence-diagram)

Add a color after `++`, for example `Clerk -> Register ++ #LightBlue`,
to fill the opened execution. In a compound shortcut the color belongs
to its activation. A whole-message URL can flank the color clause.
Run `npm run examples -- sequence-inline-execution-paints`.
[Inline execution fills](../examples/sequence-inline-execution-paints.ink) · [PlantUML Sequence, Shortcut syntax for activation, deactivation, creation](https://plantuml.com/sequence-diagram) · [PlantUML colors](https://plantuml.com/color)

Write `return Approved` to reply to the message that opened the latest
execution and close its span. With no active call, `return` replies to
the most recent message. The caption is optional.
Run `npm run examples -- sequence-return-directives`.
[Sequence return directives](../examples/sequence-return-directives.ink) · [PlantUML Sequence, Return](https://plantuml.com/sequence-diagram)

Each combined-fragment operand starts with the enclosing call context.
Keep the executions opened in an operand balanced there. A return that
needs the displayed order across operands emits an execution-order warning.
Run `npm run examples -- sequence-branch-returns`.
[Sequence branch returns](../examples/sequence-branch-returns.ink) · [OMG UML 2.5.1, §§17.6.3–17.6.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Use `autoactivate on` to open executions on ordinary receives and close
them on dashed replies. `autoactivate off` ends automatic expansion
for later messages. Explicit shortcuts and lifetime messages keep their
authored effects. Run `npm run examples -- sequence-autoactivate`.
[Sequence automatic activation](../examples/sequence-autoactivate.ink) · [PlantUML Sequence, Lifeline Activation and Destruction](https://plantuml.com/sequence-diagram)

Use ordered `numbering` events to start, pause and resume integer message
numbers. A start can set `start` and `increment`, and a resume can set
the increment for later messages. Builders expose `.numbering()`,
`.stopNumbering()` and `.resumeNumbering()`. A diagram with
`numbering: true` starts at one. Run `npm run examples -- sequence-numbering-controls`.
[Sequence numbering controls](../examples/sequence-numbering-controls.json) · [PlantUML Sequence, Message sequence numbering](https://plantuml.com/sequence-diagram)

A hierarchical start such as `"2.4:8"` preserves its separators. Each
numbered message advances the final field. An event with
`action: "increment"` and a zero-based `field` advances that field of the
next count by one and resets the fields to its right to one. Builders
expose `.incrementNumbering(field)`. Run `npm run examples -- sequence-numbering-fields`.
[Hierarchical Sequence numbering](../examples/sequence-numbering-fields.json) · [PlantUML Sequence, Message sequence numbering](https://plantuml.com/sequence-diagram)

In compact source, write `autonumber` to start at one, or
`autonumber 2.4:8 3` to set a start and step. Use `autonumber stop`
to pause and `autonumber resume` to continue. Resume also accepts a new
step. Use `autonumber inc A` or `autonumber inc B` for the first or
second field. Run `npm run examples -- sequence-autonumber`.
[Compact autonumber](../examples/sequence-autonumber.ink) · [PlantUML Sequence, Message sequence numbering](https://plantuml.com/sequence-diagram)

A canonical numbering start or resume also accepts a `format` pattern for
scalar counts, such as `"[000]"` for padded digits or `"#,##0.00"` for
grouping with two fractional zeros. Single quotes preserve special
characters in affixes. A resume with no format keeps the previous one.
Run `npm run examples -- sequence-numbering-formats`.
[Sequence numbering formats](../examples/sequence-numbering-formats.json) · [Java SE 21 DecimalFormat, Patterns](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/DecimalFormat.html)

Compact source accepts the same pattern in double quotes. Use
`autonumber 15 2 "['R'000]"` to start or `autonumber resume "(000.00)"`
to keep the pending count and replace its format. Use JSON escapes for
quotes and other special characters inside the double-quoted argument.
Run `npm run examples -- sequence-autonumber-formats`.
[Compact numbering formats](../examples/sequence-autonumber-formats.ink) · [PlantUML Sequence, Message sequence numbering](https://plantuml.com/sequence-diagram)

Use `0.00E0` for a scientific counter label or `##0.000E0` for an
engineering exponent that is a multiple of three. Exponent zeros pad
the exponent, and the mantissa rounds ties to an even final digit.
Run `npm run examples -- sequence-autonumber-scientific`.
[Scientific numbering](../examples/sequence-autonumber-scientific.ink) · [Java SE 21 DecimalFormat, Scientific Notation](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/DecimalFormat.html#scientific-notation)

A format such as `"<b>[000]"` applies Creole or legacy HTML to the number.
The message caption starts with its own formatting. Single-quote tag
attributes that contain numeric pattern characters such as `0` or `#`.
Run `npm run examples -- sequence-autonumber-rich`.
[Rich counter prefixes](../examples/sequence-autonumber-rich.ink) · [PlantUML Sequence, Message sequence numbering](https://plantuml.com/sequence-diagram) · [PlantUML Creole, Legacy HTML](https://plantuml.com/creole)

Use `%autonumber%` in a message or note to insert the most recently
displayed count. A numbered message can use its own count. A paused
message or a note uses the last displayed count, which is empty
before the first number. Compact `return` captions keep their written
text. Canonical messages can set `numberInterpolation: false` to do the
same. The visible prefix counts those messages normally.
Run `npm run examples -- sequence-autonumber-captions`.
[Sequence counter captions](../examples/sequence-autonumber-captions.ink) · [PlantUML Sequence, Message sequence numbering](https://plantuml.com/sequence-diagram)

Set `numberingText: "all-events"` in JSON or builder options to reuse
the count in fragment headers, operand guards and reference captions.
Each heading uses the last count displayed before that heading in the
authored order. The default `"messages-and-notes"` also matches compact text.
Run `npm run examples -- sequence-numbered-event-captions`.
[Sequence event captions](../examples/sequence-numbered-event-captions.json)

Use `numberingFormat` to set a BCP 47 `locale` and optional three-letter
`currency` in JSON or builder options. Keep ASCII pattern syntax such
as `#,##0.00` while the displayed digits and separators follow the locale.
Use `¤` for a currency symbol or `¤¤` for its code. Quoted affixes remain
literal. Run `npm run examples -- sequence-numbering-locale`.
[Localized Sequence numbering](../examples/sequence-numbering-locale.json) · [ECMA-402 (2025), §16.3.6](https://tc39.es/ecma402/2025/#sec-intl.numberformat.prototype.formattoparts)

The currency option takes precedence over the Unicode `cu` locale
extension and the current tender for an explicit locale territory.
With a language-only locale, the default currency code is `XXX`.
Compact source takes its numbering locale from `runtime.locale` on SDK
and MCP preprocess options or from the CLI `--locale` flag.
Run `npm run examples -- sequence-numbering-territory`.
[Territory-based numbering](../examples/sequence-numbering-territory.ink) · [Unicode CLDR 48 currency data and license](../third_party/cldr/provenance.json)
[Sequence numbering guide](number-formats.md)

A Sequence group is a labeled presentation frame with one ordered
`events` list. A JSON event uses `type: "group"`, a `label` and `events`.
Use `.group(label, body => ...)` in a JavaScript builder.
Counters and executions continue through the group body.
Run `npm run examples -- sequence-groups`.
[Ordered Sequence groups](../examples/sequence-groups.json) · [PlantUML Sequence, Grouping message](https://plantuml.com/sequence-diagram)

Set `secondaryLabel` for a caption next to the group tab. Use
`secondaryLabelNotation: "bracketed"` to display brackets around the
caption. A string in the builder's third argument sets a plain caption.
`numberingText: "all-events"` expands placeholders in both headings at
group entry. Run `npm run examples -- sequence-group-labels`.
[Sequence group headings](../examples/sequence-group-labels.json) · [PlantUML Sequence, Secondary group label](https://plantuml.com/sequence-diagram)

In compact source, open a group with `group Parcel handoff [Receipt checks]`
and close it with `end`. A trailing bracketed caption becomes the
canonical secondary label. Nested groups keep the enclosing call and
numbering state. Run `npm run examples -- sequence-groups-source`.
[Compact Sequence groups](../examples/sequence-groups-source.ink) · [PlantUML Sequence, Grouping message](https://plantuml.com/sequence-diagram)

An activation written before the first message starts at the first
interaction row. Later activation and deactivation use the nearest
authored occurrence or named receiving row.
Run `npm run examples -- sequence-initial-occurrence`.
[Initial Sequence activation](../examples/sequence-initial-occurrence.json) · [PlantUML Sequence, Lifeline Activation and Destruction](https://plantuml.com/sequence-diagram)

A canonical self message can use `selfLoopSide: "left"` to give the loop
the space to the left of its Lifeline. The default is `"right"`. JavaScript
builders accept the same field in the fourth argument to `.message()`.
Run `npm run examples -- sequence-self-loop-sides`.
[Sequence self loop geometry](../examples/sequence-self-loop-sides.json) · [OMG UML 2.5.1, §17.4.4.1](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Sequence, Message to Self](https://plantuml.com/sequence-diagram)

Write `Register <- Register` in compact source for a left-facing self
message. For `Register <-- Register`, the loop also retains the dashed
reply. Run `npm run examples -- sequence-left-self-messages`.
[Left-facing compact self messages](../examples/sequence-left-self-messages.ink) · [PlantUML Sequence, Message to Self](https://plantuml.com/sequence-diagram)

### Sequence frames

Put each CombinedFragment operand in a separate `operands` entry with its
own `events` and optional passive guard string. Use `reference` with an
`over` list for a named interaction-use box. Branch-local lifetimes stay
with their operand. Use `mainframe: {label: "Interaction name"}` to enclose
the view in an Interaction frame.
[Parcel handoff Sequence](../examples/sequence-operands.json)

The mainframe tab displays the authored label. Put `sd` in that label
to display the Interaction descriptor. It surrounds all selected pages
and keeps boundary messages on their measured body axes.
Run `npm run examples -- sequence-mainframe-geometry`.
[Sequence mainframe with a continued partition](../examples/sequence-mainframe-geometry.json) · [OMG UML 2.5.1, §17.2.4.1](https://www.omg.org/spec/UML/2.5.1/PDF)

Each guard reserves space above its operand. Nested groups and
fragments stay within that operand, and logical pages continue the
same frame. Run `npm run examples -- sequence-frame-geometry`.
[Measured Sequence frame](../examples/sequence-frame-geometry.json) · [OMG UML 2.5.1, §§17.6.3–17.6.4.3](https://www.omg.org/spec/UML/2.5.1/PDF)

Set `notation: "partition"` on a Sequence group to draw a full-width
frame with a centered heading. Use `.partition(label, body => ...)` in
the builder. Its ordered body stays in the enclosing group or operand.
Run `npm run examples -- sequence-partitions`.
[Full-width Sequence partitions](../examples/sequence-partitions.json) · [PlantUML Sequence, Partition across the entire width](https://plantuml.com/sequence-diagram)

In compact source, write `partition Receive parcel [intake]` and close
with `end` or `end partition`. The bracketed text stays in the centered
heading. Nested partitions keep their source order and participant
identities. Run `npm run examples -- sequence-partitions-source`.
[Compact Sequence partitions](../examples/sequence-partitions-source.ink) · [PlantUML Sequence partition syntax](https://plantuml.com/sequence-diagram)

Put a `section` event directly in a group or partition to mark the
next part of its ordered body. The builder accepts `.section(label)`.
Use an empty label for a plain divider. An active execution and the
message counter both continue across it.
Run `npm run examples -- sequence-sections`.
[Ordered Sequence sections](../examples/sequence-sections.json) · [PlantUML Sequence, Grouping message](https://plantuml.com/sequence-diagram)

In compact source, `else Archive signed copies` starts the next visual
section of the current group or partition. Use `else` alone for a plain
separator. The same keyword inside a CombinedFragment opens its next
operand. Run `npm run examples -- sequence-sections-source`.
[Compact Sequence sections](../examples/sequence-sections-source.ink) · [PlantUML Sequence grouping syntax](https://plantuml.com/sequence-diagram)

A group, partition or combined fragment can specify body `style` for
its outline and fill. Set `background` for a solid or gradient underlay.
Choose a seeded pattern with `fill`, or use `fill: "none"` for an open
body. Run `npm run examples -- sequence-frame-body-paint`.
[Sequence frame body paint](../examples/sequence-frame-body-paint.json) · [SVG 2 painting](https://www.w3.org/TR/SVG2/painting.html)

Use `headerStyle` for the tab's background and outline, including the
centered header of a partition. Its outline starts with the frame's
scalar paint. With `inherit: false`, the tab starts with its own gray
outline and background. Run `npm run examples -- sequence-frame-header-paint`.
[Sequence frame header paint](../examples/sequence-frame-header-paint.json) · [PlantUML Sequence, Color a group message](https://plantuml.com/sequence-diagram)

In compact source, `group#gold #aliceblue Review` puts gold on the tab
and aliceblue on the body. Use the same form with combined fragment and
partition keywords. Inkstick accepts gradients in both partition swatches.
Run `npm run examples -- sequence-frame-paint-source`.
[Compact Sequence frame paints](../examples/sequence-frame-paint-source.ink) · [PlantUML Sequence, Color a group message](https://plantuml.com/sequence-diagram)

Use compact `reference` and `referenceHeader` style blocks for
interaction reference bodies and tabs. Use `mainframe` for the outer
frame heading and outline.

[Compact Reference and Mainframe styles](sequence-frame-typography.md#compact-references-and-the-diagram-mainframe)

[Global Group styles](../examples/sequence-group-family-scopes.ink) show
body and tab defaults and a narrower `sequenceDiagram` body rule.
Full-width partitions keep their own appearance.

[Legacy Sequence frame skin parameters](sequence-frame-typography.md#legacy-sequence-frame-skin-parameters)
use the flat `SequenceGroup…` and `SequenceReference…` aliases or
a `skinparam sequence` block.

An operand or visual section can provide its own `style.background` and
`style.fill`. Each band starts with its frame's body paint. Setting
`fill: "none"` clears that band's underlay. The builder accepts options
on operands and an optional style argument in `.section(label, style)`.
Run `npm run examples -- sequence-frame-band-paint`.
[Sequence frame band paint](../examples/sequence-frame-band-paint.json)

Write `else #pink Awaiting signature` to give the next operand or
visual section its own background. A spaced swatch with an empty label
creates a plain painted band.
Run `npm run examples -- sequence-band-paint-source`.
[Compact Sequence band paint](../examples/sequence-band-paint-source.ink) · [PlantUML Sequence, Color a group message](https://plantuml.com/sequence-diagram)

Guard and section captions use a halo from the band, frame or page
background. The outline sits behind the glyphs and the text remains
selectable. Run `npm run examples -- sequence-frame-guard-halos`.
[Sequence guard and section halos](../examples/sequence-frame-guard-halos.json) · [SVG 2 paint order](https://www.w3.org/TR/SVG2/painting.html#PaintOrder)

A `divider` event places a centered caption on rails across the Sequence
body. Use `.divider(label)` in the builder. Dividers keep their position in
the event list, including inside frames or across selected pages.
Run `npm run examples -- sequence-dividers`.
[Sequence dividers](../examples/sequence-dividers.json) · [PlantUML Sequence, Divider or separator](https://plantuml.com/sequence-diagram)

A divider's `style` controls its rails. Use `labelStyle` for the caption
badge and `bandStyle` for a filled band across the body. The builder
accepts a rail style or an options object as its second argument.
Run `npm run examples -- sequence-divider-paint`.
[Sequence divider paint](../examples/sequence-divider-paint.json)

In compact source, write `== Store the signed receipt ==` on its own
line. Use `====` for a captionless separator and `\n` for a line break
inside a caption. Quotes and brackets stay in the caption. Run
`npm run examples -- sequence-dividers-source`.
[Compact Sequence dividers](../examples/sequence-dividers-source.ink) · [PlantUML Sequence divider syntax](https://plantuml.com/sequence-diagram)

Set `style.text` to choose a divider caption's size, face, emphasis,
wrap width, alignment or color. The caption box follows the measured
text. Conditional color uses the badge background by default. Compact
captions can use `\l` and `\r` for line breaks that align the whole
caption. Run `npm run examples -- sequence-divider-typography`.
[Sequence divider typography](../examples/sequence-divider-typography.json) · [PlantUML display controls](https://plantuml.com/newline)

Use `styleRules` to share divider styles across a Sequence. Target
`divider` for rails or caption typography, `divider-frame` for badge
paint, and `divider-fill` for the band that replaces the rails. Inline
settings override the corresponding rule properties. Run
`npm run examples -- sequence-divider-rules`.
[Sequence divider rules](../examples/sequence-divider-rules.json)

In compact source, style the `separator` role inside `sequenceDiagram`.
Its background paints the badge and the band, and line properties style
the badge outline. The `SequenceDividerFontName`,
`SequenceDividerFontSize`, `SequenceDividerFontColor` and
`SequenceDividerFontStyle` skin parameters also set caption properties.
Run `npm run examples -- sequence-divider-style-source`.
[Compact divider styling](../examples/sequence-divider-style-source.ink) · [PlantUML CSS styles](https://plantuml.com/style-evolution) · [PlantUML skinparam](https://plantuml.com/skinparam)

An ordered `delay` event reserves a dotted Lifeline interval. Put the
caption in `label`, or use `.delay(label)` in the builder. Lifetimes,
open executions and message numbering continue across the pause.
Run `npm run examples -- sequence-delays`.
[Sequence delays](../examples/sequence-delays.json) · [PlantUML Sequence delay notation](https://plantuml.com/sequence-diagram)

Use a delay's `style` for the paused Lifeline strokes and `style.text`
for caption typography. Conditional caption color follows the page.
Run `npm run examples -- sequence-delay-appearance`.
[Sequence delay appearance](../examples/sequence-delay-appearance.json)

In compact source, write `...` for a bare pause or
`... Wait for approval ...` for a captioned pause. Use `\n` for a line
break, or `\l` and `\r` to align the caption. Run
`npm run examples -- sequence-delays-source`.
[Compact Sequence delays](../examples/sequence-delays-source.ink) · [PlantUML Sequence delay syntax](https://plantuml.com/sequence-diagram)

Set `lifelineStyle` on a participant to choose its ordinary stroke.
`lifelineDelayStyle` selects its stroke during a pause. If omitted, the
ordinary stroke supplies the pause defaults. A delay's inline stroke
properties apply to each Lifeline during that interval.
Run `npm run examples -- sequence-lifeline-strokes`.
[Participant Lifeline strokes](../examples/sequence-lifeline-strokes.json) · [PlantUML Sequence Lifeline styles](https://plantuml.com/sequence-diagram)

Use `lifeline` and `lifeline-delay` rules to style multiple participants
with the same stroke defaults. Apply an ID, kind or stereotype selector
to a specific participant or set of participants. The `delay` role can
style caption text and supply pause stroke defaults. Run
`npm run examples -- sequence-lifeline-rules`.
[Sequence Lifeline rules](../examples/sequence-lifeline-rules.json)

Set `executionStyle` on a participant or add an `execution` style rule
to share paint across activation bars. The opening activation can
override individual properties. The resolved paint follows the span
across a logical page break. Run `npm run examples -- sequence-execution-defaults`.
[Sequence execution defaults](../examples/sequence-execution-defaults.json) · [PlantUML activation notation](https://plantuml.com/sequence-diagram)

In compact CSS, `lifeLine` controls the ordinary stroke and `delay`
controls the paused stroke and its caption. Use `activationBox` for
execution paint. `SequenceLifelineBorderColor` sets the ordinary stroke
color, and `SequenceLifelineBackgroundColor` sets the execution fill.
Run `npm run examples -- sequence-lifeline-style-source`.
[Compact Lifeline styles](../examples/sequence-lifeline-style-source.ink) · [PlantUML Sequence Lifeline styles](https://plantuml.com/sequence-diagram)

Give two messages an `anchor` and reference those names with a `duration`
event or `.duration(from, to, label)` in the builder. References can
precede their messages. Durations use the sending rows, and overlapping
labels reserve additional columns. Run `npm run examples -- sequence-durations`.
[Sequence durations](../examples/sequence-durations.json) · [PlantUML Sequence anchors and duration](https://plantuml.com/sequence-diagram)

Set `style` on a duration or pass it as the fourth builder argument.
Stroke width and dash lengths apply to the caps, stem, tips and page
continuation marks. Use `style.text` to choose the caption's font, ink,
wrap width and alignment within the measured column. Run
`npm run examples -- sequence-duration-appearance`.
[Sequence duration appearance](../examples/sequence-duration-appearance.json)

In compact source, prefix a message with `{request}` to name its sending
row. Write `{request} <-> {signed}: Authorization interval` on a separate
line. PlantUML uses `!pragma teoz true` for this syntax. Inkstick accepts the
pragma for portability. Run `npm run examples -- sequence-durations-source`.
[Compact Sequence durations](../examples/sequence-durations-source.ink) · [PlantUML Sequence anchors and duration](https://plantuml.com/sequence-diagram)

Use a canonical rule with `target: "duration"` to share a pen and caption
style across a Sequence view. The rule supplies defaults and each duration
can override individual fields. Run `npm run examples -- sequence-duration-rules`.
[Sequence duration style rules](../examples/sequence-duration-rules.json)

Use `style.text` on a message to choose its caption face, size,
ink, wrap width and row alignment. The same measurements reserve its
space between Lifelines and across logical pages. A page-colored
outline keeps the caption readable where it crosses a stroke. Run
`npm run examples -- sequence-message-typography`.
[Sequence message typography](../examples/sequence-message-typography.json)

Set a message's `style.color`, `style.width`, `style.line`,
`style.dash` or `style.roughness` to choose its stroke. The arrowhead keeps its ordinary
width. These fields leave the sending and receiving ends in place.
Run `npm run examples -- sequence-message-strokes`.
[Sequence message strokes](../examples/sequence-message-strokes.json)

Set `notation.sourceHead.shape` or `notation.targetHead.shape` to
`filled`, `open` or `notched`. Each option applies to that semantic
MessageEnd, including when the arrow points left. A found or lost
occurrence uses the UML solid dot for its unknown end. Run
`npm run examples -- sequence-message-heads`.
[Sequence message heads](../examples/sequence-message-heads.json) · [PlantUML Sequence arrow styles](https://plantuml.com/sequence-diagram)

Set `half: "top"` or `half: "bottom"` on either head to display one
wing. The wing turns with a slanted message and keeps its selected side
when the direction reverses. Run `npm run examples -- sequence-half-heads`.
[Sequence half heads](../examples/sequence-half-heads.json)

Set `notation.sourceDecoration` or `notation.targetDecoration` to
`circle` or `cross`. A circle leaves space for the selected head. A cross
serves as the displayed glyph for that end. Run
`npm run examples -- sequence-message-decorations`.
[Sequence message decorations](../examples/sequence-message-decorations.json) · [PlantUML Sequence arrow styles](https://plantuml.com/sequence-diagram)

Write `Desk <-> Tray` for a compact message with two heads. The left
participant sends the message. Use a repeated angle for an open head and
repeated dashes for a dashed shaft. Run
`npm run examples -- sequence-bidirectional-source`.
[Compact bidirectional Sequence arrows](../examples/sequence-bidirectional-source.ink) · [PlantUML Sequence arrow styles](https://plantuml.com/sequence-diagram)

Use a slash or backslash in place of an angle head for a compact half
head. For example, `Desk -\ Tray` puts the upper wing on the receiver.
Repeat the same slash to draw an open wing. Run
`npm run examples -- sequence-half-heads-source`.
[Compact Sequence half heads](../examples/sequence-half-heads-source.ink) · [PlantUML Sequence arrow styles](https://plantuml.com/sequence-diagram)

Write `Desk o-> Tray` for a circle on the sending end and `Desk ->x Tray`
for a cross on the receiving end. The same letters work with left-pointing,
two-headed and half-headed arrows. A letter within a participant name stays
part of that name. Run `npm run examples -- sequence-message-decorations-source`.
[Compact Sequence message decorations](../examples/sequence-message-decorations-source.ink) · [PlantUML Sequence arrow styles](https://plantuml.com/sequence-diagram)

Set `style.hidden: true` on a message to omit its line, heads and caption.
The measured row still reserves space and advances active numbering. Its
anchors still resolve across pages, and a destruction still ends the
receiver’s lifeline. Run `npm run examples -- sequence-hidden-messages`.
[Sequence hidden messages](../examples/sequence-hidden-messages.json) · [OMG UML 2.5.1 §§17.4.3.2–17.4.3.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Place a bracketed option in the shaft, as in `Desk -[#287D8E]> Tray`.
Use `dashed` or `dotted` for the compact dashed pen and `hidden` to omit
the message paint. Separate multiple options with commas, as in
`-[dashed,#287D8E]>`. A compact `bold` option emits a warning. Set the pen
width with `style.width` in JSON. Run `npm run examples -- sequence-arrow-options`.
[Compact Sequence arrow options](../examples/sequence-arrow-options.ink) · [PlantUML Sequence arrow color](https://plantuml.com/sequence-diagram)

Write `Desk ->(36) Tray` or `Desk (22)<- Tray` to place the receiving
occurrence that many drawing units below the sending row. Keep the
unsigned integer beside a full, undecorated receiving head. A self-call
keeps its ordinary loop. `return` inherits the shift of its activating call.
Run `npm run examples -- sequence-slant-source`.
[Compact Sequence slants](../examples/sequence-slant-source.ink) · [PlantUML Sequence slanted arrows](https://plantuml.com/sequence-diagram)

Set `labelPosition: "below"` to place a caption after the full shaft,
including its receiving point on a slant or loop. The default is `above`.
Multiline captions reserve space before the following row. Use `above`
with a named `receiveAt` row. Run `npm run examples -- sequence-caption-sides`.
[Sequence caption sides](../examples/sequence-caption-sides.json)

Set `skinparam responseMessageBelowArrow true` to place reverse-spelled
messages between distinct participants below their shafts. The final
unqualified setting applies to the whole document. A compact `return`
inherits its activating call’s placement.
Run `npm run examples -- sequence-response-captions`.
[Compact Sequence response captions](../examples/sequence-response-captions.ink) · [PlantUML Language Reference Guide §1.6.1](https://pdf.plantuml.net/1.2025.0/PlantUML_Language_Reference_Guide_en.pdf)

Use `labelAlignment: "left"`, `"center"` or `"right"` for a physical
side of the measured arrow. `"source"` and `"target"` follow the message’s
ends when it points left or right. Set `style.text.alignment` independently
to align shorter lines within the caption. Run `npm run examples -- sequence-caption-alignment-json`.
[Sequence caption alignment](../examples/sequence-caption-alignment.json)

Set `messageLabelAlignment` on the Sequence diagram for a shared
caption placement. An individual message’s placement or text alignment
takes priority. Run `npm run examples -- sequence-caption-alignment-default`.
[Sequence caption alignment default](../examples/sequence-caption-alignment-default.json)

A `styleRules` entry with `target: "message"` can select a message by
kind, ID or diagram. Set `style.messageLabelAlignment` for block placement
and `style.text` for typography. The shared `StyleSchema` accepts the
placement field. Style rules can apply it to `message` or `element`.
Message rules also set scalar shaft paint. Match rules before measuring
the caption, then apply the message’s inline style.
Run `npm run examples -- sequence-message-rules`.
[Sequence message style rules](../examples/sequence-message-rules.json) · [PlantUML style cascade](https://plantuml.com/style-evolution)

Attach reusable presentation groups to a message with `styleClasses`.
Use `selector.styleClass` for an exact match and `selector.excludeIds`
to omit selected message IDs. Message IDs and timing anchors each
have their own namespace. Inline message style applies last.
Run `npm run examples -- sequence-message-style-classes`.
[Sequence message style classes](../examples/sequence-message-style-classes.json) · [PlantUML style targets](https://plantuml.com/style-evolution)

In compact Sequence source, write message classes after the second
participant and any execution shortcut and color. Put the optional URL and
caption after the groups, as in `Desk -> Records <<filing>>: File receipt`.
Run `npm run examples -- sequence-message-style-classes-source`.
[Compact Sequence message classes](../examples/sequence-message-style-classes-source.ink)

Add `MaximumWidth` under a dot-prefixed class inside a Sequence `Arrow`
style block to wrap matching captions. Matching uses the stylesheet
declarations that precede each message. The first matching class in
the message wins when several classes provide a width.
Run `npm run examples -- sequence-message-class-width`.
[Class-qualified message width](../examples/sequence-message-class-width.ink) · [PlantUML style targets](https://plantuml.com/style-evolution)

In a Sequence `Arrow` style block, use `LineColor`, `LineThickness` and
`LineStyle` for shaft paint. Set `FontColor`, `FontSize`, `FontStyle`,
`FontName` and `HorizontalAlignment` for captions. When an arrow also has
a bracketed color, it takes precedence over the class's shaft color.
Run `npm run examples -- sequence-message-class-style`.
[Class-qualified message paint](../examples/sequence-message-class-style.ink) · [PlantUML style properties](https://plantuml.com/style-evolution)

Set `style.strokeGradient` to a linear gradient with two colors and a
direction. Message heads inherit it unless `style.headGradient` supplies
a separate gradient. Pass `headGradient: null` to use the scalar head
color. Both gradients also work in `message` style rules.
Run `npm run examples -- sequence-message-gradients`.
[Sequence shaft and head gradients](../examples/sequence-message-gradients.json) · [SVG 2 linear gradients](https://www.w3.org/TR/SVG2/pservers.html#LinearGradients)

In a compact Sequence `Arrow` CSS block, two `LineColor` stops paint the
head with a gradient and the shaft with the first color. Write a literal
`LineColor` or a bracketed arrow color to select scalar paint again.
Run `npm run examples -- sequence-message-gradients-source`.
[Compact Sequence gradients](../examples/sequence-message-gradients-source.ink) · [PlantUML gradient color syntax](https://plantuml.com/color)

Use `skinparam ArrowColor` for the compact arrow default. A two-color
value paints the full shaft in Class diagrams and the endpoint in
Sequence diagrams. Use `skinparam SequenceArrowColor` to scope the
default to Sequence. Legacy arrow colors and CSS line colors follow
their written declaration order.
Run `npm run examples -- legacy-arrow-color-class legacy-arrow-color-sequence`.
[Class arrow defaults](../examples/legacy-arrow-color-class.ink) · [Sequence arrow defaults](../examples/legacy-arrow-color-sequence.ink) · [PlantUML Skinparam](https://plantuml.com/skinparam)

Use `skinparam sequenceMessageAlign left`, `center`, `right` or `direction`
for compact Sequence captions. `direction` follows the sending end.
Arrow CSS `HorizontalAlignment reverseDirection` follows the receiving end.
The legacy `reverseDirection` value falls back to left with a warning.
Run `npm run examples -- sequence-caption-alignment-source`.
[Compact Sequence alignment](../examples/sequence-caption-alignment-source.ink) · [PlantUML Skinparam text alignment](https://plantuml.com/skinparam)

Set `messageLabelSpan: "diagram"` to give long captions room across the
sheet while keeping participant columns and self loops compact. Set
`style.text.wrapWidth` on a message to wrap its caption explicitly.
Run `npm run examples -- sequence-caption-spans`.
[Sequence caption spans](../examples/sequence-caption-spans.json) · [PlantUML Sequence message spans](https://plantuml.com/sequence-diagram)

Use `!pragma sequenceMessageSpan on` for diagram-wide captions in
compact source. Use `off` to return to participant-constrained captions.
The final value applies to all logical pages.
Run `npm run examples -- sequence-caption-spans-source`.
[Compact Sequence caption spans](../examples/sequence-caption-spans-source.ink) · [PlantUML Sequence message spans](https://plantuml.com/sequence-diagram)

Use `skinparam maxMessageSize 160` or `skinparam wrapMessageWidth 160` to wrap
compact Sequence messages and graph relationship labels to a logical-pixel
width. Use CSS `MaximumWidth` inside an `Arrow` block for a scoped override.
Zero keeps authored line breaks and disables automatic wrapping.
Run `npm run examples -- sequence-caption-wrap-source`.
[Compact caption wrapping](../examples/sequence-caption-wrap-source.ink) · [PlantUML Sequence text wrapping](https://plantuml.com/sequence-diagram)

Use a Sequence `note` event to put a caption over the participant IDs in
`over`. Set `position: "across"` with every ID to span all lifelines.
Choose `shape: "folded"`, `"rectangle"` or `"hexagon"`, and add `link`
for a whole-note destination. The builder spells this
`note(over, label, options)`. Run `npm run examples -- sequence-centered-notes`.
[Centered Sequence notes](../examples/sequence-centered-notes.json) · [PlantUML Sequence notes](https://plantuml.com/sequence-diagram)

Set `position: "left"` or `"right"` to place a note beside the outermost
covered participant on that side. The note reserves the space its
caption needs. Run `npm run examples -- sequence-side-notes`.
[Side Sequence notes](../examples/sequence-side-notes.json) · [PlantUML Sequence notes beside a participant](https://plantuml.com/sequence-diagram)

Set `aligned: true` on each following note to align it with the
preceding note's top. Add the notes consecutively in the same event
list. The tallest caption sets the space before the next event.
Run `npm run examples -- sequence-aligned-notes`.
[Aligned Sequence notes](../examples/sequence-aligned-notes.json) · [PlantUML Sequence alignment](https://plantuml.com/sequence-diagram)

Write `note over ID` or `note across` in compact Sequence source.
Use `rnote` for a rectangle or `hnote` for a hexagon, and prefix a
following note with `/` for top alignment. Put `[[URL]]` in the header
before the colon or multiline caption. Close a block with `end note`
or its matching shaped ending. Run `npm run examples -- sequence-note-source`.
PlantUML 1.2026.8 exposes the inline caption destination in its SVG
for this example.
[Compact Sequence notes](../examples/sequence-note-source.ink) · [PlantUML Sequence note syntax](https://plantuml.com/sequence-diagram) · [PlantUML notes with hyperlinks](https://plantuml.com/link)

Write `note left of ID` or `note right of ID` to place the note beside
one participant. Omit `of ID` to use the preceding message's participants.
A self-message or boundary message contributes one participant. Use a
header URL for the whole note and caption links for individual phrases.
Run `npm run examples -- sequence-side-note-source`.
[Compact Sequence side notes](../examples/sequence-side-note-source.ink) · [PlantUML Sequence, Notes on messages](https://plantuml.com/sequence-diagram)

Apply note `style` directly, or set a reusable `note` rule selected by
`noteShape` or a value from the note's `styleClasses`. Compact source
accepts a hidden `<<style>>` after the participant list and a `#color`
before the caption. [Note appearance guide](sequence-note-appearance.md)

### Sequence receive rows and executions

In compact Sequence source, use `activate ID` and `deactivate ID` to
begin and finish a bar at the adjacent message. Repeat `activate` to
nest a bar and close the inner bar first. Balance the directives within
an operand for branch-local execution. A span carried across operand
boundaries follows displayed event order. Run
`npm run examples -- sequence-execution-source`.
[Compact Sequence executions](../examples/sequence-execution-source.ink) · [PlantUML Sequence, Lifeline Activation and Destruction](https://plantuml.com/sequence-diagram) · [OMG UML 2.5.1 §§17.5.3 and 17.12.8](https://www.omg.org/spec/UML/2.5.1)

Set `receiveAt` on a message and give a later `space` event in the same
operand the matching `point`. Other sends can appear between those rows.
Put `activate` or `deactivate` immediately after the point that marks its
boundary. Pair them with the same `execution` key on one participant when
spans overlap. A point is view order without a physical timestamp.
[Delayed confirmation JSON](../examples/sequence-receive-rows.json)

Set `style` on a canonical `activate` event or pass it as the second
argument of `builder.activate(participant, style, execution)`. Nested
bars each use their own opening event's paint. A span that crosses a
page break keeps its paint on every page. Run
`npm run examples -- sequence-execution-paints`.
[Painted execution bars](../examples/sequence-execution-paints.json) · [OMG UML 2.5.1 §17.2.4.4](https://www.omg.org/spec/UML/2.5.1)

Append a single color to a compact `activate` statement, such as
`activate Register #Pink`. Use named colors or hexadecimal shorthand.
Each nested activation can choose a different fill. Run
`npm run examples -- sequence-execution-color-source`.
[Compact execution colors](../examples/sequence-execution-color-source.ink) · [PlantUML choosing colors](https://plantuml.com/color)

Use `destroy ID` after an interaction row to end the participant's
Lifeline and any open execution at that point. A later message on the
same axis selects a display lifetime and produces a validation warning.
Run `npm run examples -- sequence-destroy-source`.
[Compact Lifeline destruction](../examples/sequence-destroy-source.ink) · [PlantUML Lifeline Destruction](https://plantuml.com/sequence-diagram) · [OMG UML 2.5.1 §17.4.4.2](https://www.omg.org/spec/UML/2.5.1)

A Sequence drawing repeats its participant labels in a footbox row.
Set `view.footbox` to `false` in JSON or builder options to omit this
row from every page. The drawing still measures Lifeline endpoints
from the interaction events. Run `npm run examples -- sequence-hidden-footboxes`.
[Sequence without footboxes](../examples/sequence-hidden-footboxes.json) · [PlantUML Sequence, Removing Foot Boxes](https://plantuml.com/sequence-diagram)

Write `hide footbox` or `show footbox` in compact Sequence source to
set the same view option. The last selector applies to the diagram
and its logical pages. Run `npm run examples -- sequence-footbox-source`.
[Compact Sequence footboxes](../examples/sequence-footbox-source.ink) · [PlantUML Sequence, Removing Foot Boxes](https://plantuml.com/sequence-diagram)

Set `view.unlinked` to `"hide"` to draw participants used in messages,
executions, destruction events, and explicit note or reference targets.
An across note spans the visible roster. The canonical model keeps the
authored participants and coverage. Run `npm run examples -- sequence-hidden-unlinked`.
[Sequence with unlinked participants hidden](../examples/sequence-hidden-unlinked.json) · [PlantUML Sequence, Hide unlinked participant](https://plantuml.com/sequence-diagram)

Write `hide unlinked` or `show unlinked` in compact source to select
the participant roster for the whole diagram. A later selector can
restore the authored participants. Run `npm run examples -- sequence-unlinked-source`.
[Compact unlinked participant selection](../examples/sequence-unlinked-source.ink) · [PlantUML Sequence, Hide unlinked participant](https://plantuml.com/sequence-diagram)

Set a participant's `order` in canonical JSON or builder options to
place Lifelines from the lowest value to the highest. An omitted value
counts as zero. Equal values use the authored order. Run
`npm run examples -- sequence-participant-order`.
[Ordered Sequence participants](../examples/sequence-participant-order.json) · [PlantUML Sequence, Declaring participant](https://plantuml.com/sequence-diagram)

In compact source, write `participant Desk order 30` or add `order`
after a quoted participant's alias and before its URL. The first
declaration sets the rank. Run `npm run examples -- sequence-participant-order-source`.
[Compact participant ordering](../examples/sequence-participant-order-source.ink) · [PlantUML Sequence, Declaring participant](https://plantuml.com/sequence-diagram)

Set a participant's `stereotypes` to ordered strings or typed display
labels with `name`, optional `label` and `delimiters`. The captions appear
above the participant name by default. Set `view.stereotypePosition` to
`"bottom"` to place them below, or `view.stereotypes` to `false` to hide
them. Run `npm run examples -- sequence-participant-stereotypes`.
[Sequence participant stereotypes](../examples/sequence-participant-stereotypes.json) · [PlantUML Sequence, Stereotypes and Spots](https://plantuml.com/sequence-diagram)

Set `spot` on a participant to an object such as
`{"label":"R","color":"#add1b2"}`. The colored circle appears in each
header and footbox beside the caption, including on selected pages.
`view.stereotypes: false` also hides the spot.
Run `npm run examples -- sequence-participant-spots`.
[Sequence participant spots](../examples/sequence-participant-spots.json) · [PlantUML Sequence, Stereotypes and Spots](https://plantuml.com/sequence-diagram)

Set a Sequence participant's `kind` to `"boundary"`, `"control"` or
`"entity"` for the corresponding head symbol. Regular messages still
use the participant IDs and Lifeline axes. A creation message meets
the receiver's symbol at its visible edge.
Run `npm run examples -- sequence-participant-symbols`.
[Sequence participant symbols](../examples/sequence-participant-symbols.json) · [PlantUML Sequence, Declaring participant](https://plantuml.com/sequence-diagram)

Set a participant's `style.background` to a color or two-stop gradient.
The paint follows its measured symbol into the footbox. Boxed captions
resolve link contrast against the panel, and actor captions use the
drawing sheet. Run `npm run examples -- participant-head-background`.
[Gate receipt handoff](../examples/participant-head-background.json) · [PlantUML participant colors](https://plantuml.com/sequence-diagram#declaring-participant)

Use `participant.style.fill` to choose a solid or patterned silhouette,
or `none` for transparent heads and footboxes. The fill follows the
symbol and its owner link. Run `npm run examples -- participant-head-fill`.
[Cargo clearance](../examples/participant-head-fill.json)

Set `participant.style.color` or `strokeGradient` for the head and
footbox outline. Use `width`, `dash` and `roughness` to control that
stroke. `width: 0` hides it. Lifeline strokes are controlled separately.
Run `npm run examples -- participant-head-outline`.
[Certified seal transfer](../examples/participant-head-outline.json)

Use `participant.style.text` to select the caption face, size, alignment
and wrap width. The measured face repeats in the head and footbox.
An explicit wrap width of zero uses authored line breaks alone.
Use the caption's hyperlink fields to style its inline links. Run
`npm run examples -- participant-caption-typography`.
[Freight approval](../examples/participant-caption-typography.json)

Use `participant.stereotypeTextStyle` to override the caption typography
for stereotype rows. Those rows inherit the participant face and use
italic emphasis unless a style selects otherwise. Run
`npm run examples -- participant-stereotype-typography`.
[Inspection clearance](../examples/participant-stereotype-typography.json) · [PlantUML Sequence Stereotypes and Spots](https://plantuml.com/sequence-diagram#stereotypes-and-spots)

In canonical `styleRules`, use target `participant` for a Sequence
silhouette and its caption, or `participant-stereotype` for stereotype
typography. Select a kind, ID or stereotype to scope the rule. Inline
typography has precedence. Run `npm run examples -- participant-style-rules`.
[Cold-chain clearance](../examples/participant-style-rules.json) · [PlantUML styles](https://plantuml.com/style-evolution)

Use `skinparam ParticipantFontName`, `ParticipantFontSize`,
`ParticipantFontColor` or `ParticipantFontStyle` to set caption typography
for ordinary participant boxes. The stereotype caption takes the same
type settings and can override them through `ParticipantStereotypeFont…`.
Run `npm run examples -- source-participant-fonts`.
[Inventory release](../examples/source-participant-fonts.ink) · [PlantUML Skinparam](https://plantuml.com/skinparam)

Use `SequenceStereotypeFont` with a `Name`, `Size`, `Style`, or `Color`
suffix to style participant stereotype captions, including repeated
footboxes. A `stereotype` sub-block inside `skinparam sequence` accepts
the same font fields. Participant names and message captions use their
own rules.

Run `npm run examples -- source-sequence-stereotype-fonts`.
[Receiving station stereotype captions](../examples/source-sequence-stereotype-fonts.ink)
· [PlantUML Sequence stereotypes](https://plantuml.com/sequence-diagram)

Use the silhouette name to scope a legacy font setting. For example,
`ActorFontColor` selects actors, and `QueueFontSize` selects queues.
`EntityStereotypeFontColor` targets the entity stereotype text.
Run `npm run examples -- source-participant-shape-fonts`.
[Dispatch triage](../examples/source-participant-shape-fonts.ink) · [PlantUML Skinparam](https://plantuml.com/skinparam)

In a `<style>` block, use `participant { ... }` for ordinary participant
font settings. It also styles the stereotype row. Nest `.priority { ... }`
inside the role to qualify a rule. When more than one displayed stereotype
provides the same property, the first stereotype in the declaration wins.
Run `npm run examples -- source-participant-css-fonts`.
[Manifest approval](../examples/source-participant-css-fonts.ink) · [PlantUML Style](https://plantuml.com/style-evolution)

Use the shape name as the CSS role for Actor, Boundary, Control, Entity,
Database, Collections and Queue. An unqualified shape role reaches both
Description and Sequence surfaces. Nest the role in `sequenceDiagram`
to limit its effect to Sequence. Run `npm run examples -- source-shape-css-fonts`.
[Dispatch gate](../examples/source-shape-css-fonts.ink) · [PlantUML Style](https://plantuml.com/style-evolution) · [PlantUML Deployment](https://plantuml.com/deployment-diagram)

In compact source, put the participant color after the alias, any order
and any owner link. For example, `participant Desk order 2 #lightblue`
selects a solid fill, and `actor Gate #palegreen|darkseagreen` selects a
horizontal gradient. Later declarations keep the first paint. Run
`npm run examples -- source-participant-background`.
[Gate release checklist](../examples/source-participant-background.ink) · [PlantUML color gradients](https://plantuml.com/color)

A canonical participant's `header` overrides its drawn label. Set
`header: ""` for a compact unnamed symbol while messages and owner
links still use the participant ID. `headerUnderline: true` draws solid
underlines on the caption rows in the head and footbox. Run
`npm run examples -- canonical-participant-header`.
[Sealed manifest example](../examples/canonical-participant-header.json) · [PlantUML multiline participants](https://plantuml.com/sequence-diagram#declaring-participant-on-multiline)

In compact Sequence source, start a multiline caption with
`participant Desk [` and put the closing bracket on its own line. Use a
single blank body line for a compact empty header. An unquoted name
identifies the lifeline in messages, and order, stereotypes and color
can precede the opening bracket. Run
`npm run examples -- source-participant-header`.
[Cargo seal review](../examples/source-participant-header.ink) · [PlantUML multiline participants](https://plantuml.com/sequence-diagram#declaring-participant-on-multiline)

Use `skinparam sequenceParticipant underline` to underline participant
captions, including inferred participants and footboxes. The last global
value applies across the whole Sequence. Set `Participant underline`
inside a multiline `skinparam sequence` block for the same result.
Run `npm run examples -- source-participant-underline`.
[Cold storage handoff](../examples/source-participant-underline.ink) · [PlantUML Sequence Skinparam](https://plantuml.com/sequence-diagram#skinparam)

Use `"kind": "collections"` for a Sequence participant drawn as two
layered record cards. The participant has one Lifeline and uses the same
IDs, links and page controls as other participants.
Run `npm run examples -- sequence-collections`.
[Sequence collections](../examples/sequence-collections.json) · [PlantUML Sequence, Declaring participant](https://plantuml.com/sequence-diagram)

Use `"kind": "database"` for a vertical database symbol above the
caption, or `"kind": "queue"` for a horizontal queue cylinder around its
caption. Messages address the participant ID in both cases.
Run `npm run examples -- sequence-storage-heads`.
[Sequence storage heads](../examples/sequence-storage-heads.json) · [PlantUML Sequence, Declaring participant](https://plantuml.com/sequence-diagram)

In compact Sequence source, write the kind before the name or alias.
For example, `database "Inventory store" as Store` declares a Database.
The same form works for `boundary`, `control`, `entity`, `collections` and
`queue`. Run `npm run examples -- sequence-participant-kinds-source`.
[Compact participant kinds](../examples/sequence-participant-kinds-source.ink) · [PlantUML Sequence, Declaring participant](https://plantuml.com/sequence-diagram)

A lowercase `sequence` on its own line is an optional type marker in
compact Inkstick Sequence source. Put `uml 2.5.1` on its own line to
record the UML edition. Run `npm run examples -- sequence-type-marker`.
[Sequence type marker example](../examples/sequence-type-marker.ink)

Write a bare numeric, Unicode or dotted name in a compact participant
declaration for a display name with a generated canonical ID. A quoted
message endpoint such as `"17"` binds the same declared identity.
Run `npm run examples -- sequence-display-names-source`.
[Compact display names](../examples/sequence-display-names-source.ink) · [PlantUML Sequence, Use non-letters in participants](https://plantuml.com/sequence-diagram)

Use bare display names directly in messages, such as `倉庫 -> 17`.
An undeclared endpoint introduces a Lifeline with the given caption.
Quoted and bare spellings of the same name refer to that same Lifeline.
Run `npm run examples -- sequence-bare-endpoints`.
[Bare Sequence endpoints](../examples/sequence-bare-endpoints.ink) · [PlantUML Sequence, Use non-letters in participants](https://plantuml.com/sequence-diagram)







Write `participant Register <<(R,#add1b2) receiver>>` to set the
same spot in compact source. Use a CSS named color or six-digit RGB hex
and omit the caption after the parentheses for a spot alone.
Run `npm run examples -- sequence-participant-spots-source`.
[Compact participant spots](../examples/sequence-participant-spots-source.ink) · [PlantUML Sequence, Stereotypes and Spots](https://plantuml.com/sequence-diagram)

Set the diagram's `stereotypeDelimiters` to `"angle"` to display default
node and participant tags as `<<name>>`. Omit the setting for guillemets.
An individual tag's `delimiters` can choose its own display. Run
`npm run examples -- class-stereotype-delimiters sequence-stereotype-delimiters`.
[Class example](../examples/class-stereotype-delimiters.json) · [Sequence example](../examples/sequence-stereotype-delimiters.json) · [PlantUML Sequence, Stereotypes and Spots](https://plantuml.com/sequence-diagram)

Write `skinparam guillemet false` for default angle delimiters in compact
source. The final global setting also applies to participants and nodes
declared earlier. Use `true` for guillemets. Run
`npm run examples -- class-guillemets-source sequence-guillemets-source`.
[Compact Class example](../examples/class-guillemets-source.ink) · [Compact Sequence example](../examples/sequence-guillemets-source.ink) · [PlantUML Sequence, Stereotypes and Spots](https://plantuml.com/sequence-diagram)

Sequence angle captions keep the authored padding in their canonical
`label` field, with the stereotype identity stored in `name`. The caption
uses the renderer's ordinary text measurement and wrapping.
Run `npm run examples -- sequence-angle-padding-source`.
[Compact angle caption example](../examples/sequence-angle-padding-source.ink)

Compact Class and Object angle captions also retain authored padding.
Run `npm run examples -- class-angle-padding-source`.
[Compact Class angle caption example](../examples/class-angle-padding-source.ink) · [PlantUML Class, Notes and stereotypes](https://plantuml.com/class-diagram)


Write `participant Register <<ledger>> <<receiver>>` for stereotype
captions in compact source. Place the groups before an `order` modifier
or owner URL. Run `npm run examples -- sequence-participant-stereotypes-source`.
[Compact participant stereotype captions](../examples/sequence-participant-stereotypes-source.ink) · [PlantUML Sequence, Stereotypes and Spots](https://plantuml.com/sequence-diagram)

Write `skinparam stereotypePosition bottom` before the first participant
declaration or reference to place compact stereotype captions below the
participant name. Use `hide stereotype` or `show stereotype` to control
their visibility for the diagram. Run `npm run examples -- sequence-stereotype-controls-source`.
[Compact stereotype view controls](../examples/sequence-stereotype-controls-source.ink) · [PlantUML Sequence, Position of the stereotypes](https://plantuml.com/sequence-diagram)

### Native Sequence projection

For a native workspace, pass an explicit Interaction to
`projectNativeSequenceView`. Put horizontal placement in
`interactionView.lifelineOrder` and valid scope permutations in
`interactionView.linearizations`. The projection keeps the original
native flow and emits canonical Sequence JSON plus qualified bindings.
[Native locker view](../examples/semantic/locker-sequence-view.mjs)

### Native Timing facts

Use `describeNativeTiming` for qualified StateInvariant, observation and
temporal-bound identities. Keep interval literals as exact native atoms
and keep symbolic captions as passive data.
[Native Timing example](../examples/semantic/locker-timing-facts.mjs)

### Timing gaps

Use `{kind: "gap"}` for an interval whose state is unspecified and
`{kind: "hidden"}` to omit the trace for an interval. Put either value
in `initial` or in a change's `state` and keep the same time domain.
[Observer coverage example](../examples/timing-gaps.json)

### Timing samples and ruler captions

Use `notes` with a track ID and an `at` point to label a sample. Set
`position: "top"` or `"bottom"` and choose a plain or folded box.
For a manual ruler, give `timeTicks` numeric `at` positions and optional
text labels. Labels can show exact decimals independently of plot spacing.
[Exact ruler example](../examples/timing-exact-captions.json)

Set `link` on a canonical Timing note to make its measured callout
clickable. The `note()` builder accepts the same object. A tooltip alone
shows a hover hint, and links inside the caption retain their own
destinations. Run `npm run examples -- timing-note-links`.
[Timing note links](../examples/timing-note-links.json) · [PlantUML Using notes](https://plantuml.com/timing-diagram#using-notes)

Set `notes[].style.text` for caption typography or use a `note` style
rule scoped to `timing`. A folded note also accepts surface and edge paint.
[Timing note styles](timing-note-styles.md)

Use `messages[].style` for Timing shaft and caption paint. Use
`messages[].link` to open a destination from the rendered message.
[Timing message paint and links](timing-message-style.md)

Set `highlights[].style.text` to give a Timing range caption its own font,
ink, and wrapping. A coincident start and end marks one instant.
[Timing Highlight captions](timing-highlight-captions.md)

### Native Timing views

For a native Timing view, define exact time strings and qualified samples
in `timingView`. Add positive segments only where the view should draw
a StateInvariant as an interval. The output retains exact role bindings
and uses relative measured chart positions.
[Native Timing view](../examples/semantic/locker-timing-view.mjs)

### Selected behavioral workspaces

Use `projectNativeStaticViews` to inspect several explicitly selected
Activity, StateMachine, Sequence and Timing views in one request.
For subsequent native and view edits, use `NativeStaticWorkspaceRepository`.
[Combined parcel workspace](../examples/semantic/parcel-operations-workspace.mjs)

### Typed native declarations

Use `buildNativeUmlWorkspace` with declared native resource aliases and
explicit view occurrences. The result keeps a source origin for every
authored record and preserves canonical JSON for the existing validators
and renderers.
[Locker declarations](../examples/semantic/locker-authoring.mjs)
[Typed native authoring guide](native-js-authoring.txt)

### Drawing XMI

Set `format: "xmi"` and select `xmiDialect` when requesting an XML
carrier with `inkstick_render`. A named collection accepts document or
logical page selection. Use the native model interchange tools when
resolved resource IDs and semantic ownership are required.
[Drawing XMI](drawing-xmi.md) · [Native semantic resources](semantic-resources.md)

Set `textFormat: "creole"` on JSON or a JavaScript builder to format display
captions for SVG and PNG. Keep authored markup out of stable IDs, endpoint
references and kinds. See [inline display syntax](rich-text.md).

Compact source detects Creole markers on display captions. Resolve
`text-syntax` and `text-unsupported` diagnostics at the marked token.

Use `<:smile:>` for an attributed emoji in a Creole caption. Put
`emoji 26` on its own in a compact source document to draw a specimen
table for that prefix. Use `emojiCatalog` to inspect choices in the SDK.
[Emoji specimens and export notices](rich-text.md#inspect-the-emoji-catalog)

Use `<qrcode:PAYLOAD>` to encode data in a compact display caption.
The module scale defaults to 3. An explicit Creole caption in canonical
JSON accepts the same spelling. [QR symbols](qrcodes.md)

Use `<math>sqrt(x^2+y^2)</math>` or `<latex>\frac{x}{y}</latex>`
for a mathematical display span. Put the formula on one caption row
and supply the same tags in canonical Creole text. [Mathematics](mathematics.md)

Group Sequence messages with `alt`, `opt`, `loop`, `par`, `break` or
`critical`. Add the first guard after the opener, use `else` for the next
operand and close each nested fragment with `end`. Extra regions in an
operator restricted to one operand are retained as a passive view and
produce a warning. [Sequence branches](../examples/sequence-branches.ink) · [PlantUML Grouping message](https://plantuml.com/sequence-diagram)

Use `ref over A, B: Label` for a passive reference spanning those
Lifelines. For several display lines, put the caption below the opener
and terminate it with `end ref`. Quote a Lifeline name with spaces.
[Sequence references](../examples/sequence-references.ink) · [PlantUML Reference](https://plantuml.com/sequence-diagram)

Omit an endpoint in `Desk ->` or `-> Desk` to connect to the drawing edge.
Write `[` on the left or `]` on the right to mark that side explicitly.
A `?` endpoint draws a short connection. The arrowhead still identifies
which end receives the message. Both forms reserve room at the selected
edge for the measured caption.
[Sequence boundaries](../examples/sequence-boundaries.ink) · [PlantUML incoming and outgoing messages](https://plantuml.com/sequence-diagram)

### PNG image maps

Use `renderMappedPng(input, { name, scale })` to get the PNG and matching
HTML map. Set the HTML image's `usemap` attribute to `#` followed by `name`,
and render it at the returned pixel dimensions. Inline captions use `[[...]]`
links and optional tooltips. `[left, top, right, bottom]` coordinates are
relative to the upper-left image pixel. [Image map guide](image-maps.md)

### EPS print output

Use `renderEps` or `iterateEpsDocuments` with `text: "selectable"` to embed
bundled Type 3 resources in each page. `inkstick_render` accepts either
`format: "eps"` or `format: "eps:text"`. Both use physical PostScript
points and `.eps` filenames. [EPS guide](eps-export.md)

### PDF print output

Use `renderPdf` to compose selected diagram pages into one booklet.
Request `format: "pdf"` from CLI or `inkstick_render` for one PDF resource
per view. Set `metadata: true` to attach the selected canonical model and
recoverable source. [PDF guide](pdf-export.md)

### Visio XML output

Use `renderVdx` for one drawing and `iterateVdxDocuments` or
`renderVdxDocuments` for named selections. CLI and `inkstick_render`
accept `format: "vdx"`. Each result is in Visio inches and includes
measured editable paths plus separately reported media fallbacks.
[Visio XML guide](vdx-export.md)

### LaTeX and TikZ output

Use `renderLatex` for one drawing or `iterateLatexDocuments` to select
logical pages and physical tiles. CLI and `inkstick_render` accept
`format: "latex"` for a standalone document and `"latex:nopreamble"`
for an embeddable picture. Keep the TeX resource and its returned PNG
files at the declared relative locations. [LaTeX guide](latex-export.md)

Set `pageStyle.background` to change the full page surface. Use a CSS color
or a two-stop `linear-gradient` with a direction and two colors. See the
[page background example](page-backgrounds.md).

Use `titleStyle` or an annotation’s `style` for lettering and spacing.
Set `text.wrapWidth` in logical pixels to fit prose, or use zero to keep
authored rows. Set `text.color` to a literal color or give a
`conditional-color` its `light` and `dark` branches. Assign frame paint
separately using `titleFrameStyle` or `frameStyle`. For defaults shared
by a role, use a canonical `styleRules` entry with the role name or its
`-frame` counterpart.
[Measured annotation examples](document-frame-paints.md)
