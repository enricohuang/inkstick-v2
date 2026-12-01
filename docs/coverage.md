# Diagram coverage

| Family | Canonical JSON and builder | SVG |
| --- | --- | --- |
| Class | Named Classes, Association, Generalization and [ordered JSON data nodes](json-data.md) | Measured Class boxes and orthogonal connections |
| Object | Named instances, slot rows, ordered JSON data nodes and [link views](object-link-views.md) | Underlined instance captions, recursive data tables and measured link routes |
| Component | Components, artifacts, named interfaces, [InterfaceRealization](interface-realization-builder.md) and connectors | Three component views and route-oriented assembly symbols |
| Composite Structure | Structured classifiers, parts, ports and delegation | Nested parts and owned port attachments |
| Package | Package scopes, dependencies, import and merge | Tabbed frames and compound routes |
| Deployment | Devices, execution environments and artifacts | Three-faced node silhouettes and nested placement |
| Use Case | Actors, use cases, system boundaries, Include and Extend | Actor glyphs, use case ellipses and attached relationship routes |
| Activity | Actions, object nodes, control and object flows, [conditional chains](workflow-conditional-chains.md) and [nested arranged lanes](workflow-nested-swimlanes.md) | Rounded actions, initial/final glyphs, oriented fork/join bars and measured predicate rows or columns |
| State | States, compound scopes, [ordered Regions](state-regions.md), [history endpoints](state-history-endpoints.md), pseudostates and [transition adornments](state-transition-adornments.md) | Rounded state boxes, internal captions, directed pseudostates and [boundary display stencils](state-display-stencils.md) |
| Profile | Stereotype definitions, metaclass references and Extension edges | Classifier compartments and filled Extension heads |
| Communication | Collaborator objects, actor and component views, links and numbered messages | Sequence expression captions and directed message paths |
| Interaction Overview | Interaction-use nodes and guarded control flow | Measured reference frames with ref tabs |
| Flowchart | Process, terminator, decision, input/output and guarded flow | Workflow silhouettes with directed branches and loops |
| Sequence | Ordered participants and sync, async and reply messages | Measured lifelines, message rows, self-calls and numbering |
| Timing | Categorical, binary, analog and periodic tracks, messages and duration constraints | Shared ruler and measured signals. Compact robust, concise, rectangle, binary, analog and clock modes |

[Condition views](workflow-condition-views.md) support external or inset Decision captions and oriented merge lines while preserving guards and flow ends.
[Classic Activity source](legacy-activity-source.md) reads named transitions, continuation arrows, literal Unicode, numeric or dotted aliases, named synchronization bars, branch scopes, nested lexical partitions attached notes, physical quoted captions, styled arrows, action decorations and qualified action shapes into the same workflow model.
[Activity terminal paints](legacy-activity-source.md#terminal-paints) apply to both Activity source dialects.
[Synchronization bar paint](legacy-activity-source.md#bar-paint) covers classic and compact Activity and State.
[Compact circle paints](compact-circle-paints.md) select State and Activity terminal marks while keeping their control-flow roles.
[State History paint](compact-circle-paints.md#state-history) measures the H and H* glyphs with the active font.
[Compact symbol shadows](compact-circle-paints.md#compact-symbol-shadows) accept canonical model and compact stylesheet distances, retain graph routes and reserve export bounds.
[Classifier row alignment](classifier-compartments.md#compact-row-alignment) reads compact caption break controls into typed and opaque row styles.
[Classifier corners](classifier-corners.md) shape Class and Object boxes from canonical distances and scoped RoundCorner declarations.
[Classifier shadows](classifier-corners.md#classifier-shadows) accept canonical and scoped Class/Object stylesheet distances, preserving the silhouettes and connector routes.
[Caption inspection](caption-inspection.md) reads plain text from SDK layout rows and derived rich text content.
[Relationship box attachments](association-boxes.md) connect a displayed Class or Object box to a relationship path.
[Spot style rules](spot-style-rules.md) select Class and Sequence marks by owner or displayed label.
[Parallel Sequence frames](sequence-parallel-frames.md) place sibling groups and fragments across their measured participant spans.
The historical `par2` tab uses the same Par operator and operands.
[Parallel Sequence messages](sequence-parallel-messages.md) prefer a common send row while keeping coincident shafts legible.
[Sequence boxes](sequence-boxes.md) draw measured nested scopes over existing participant IDs.

[ZIP and JAR source libraries](archive-libraries.md) supply SDK module resolvers.
Compact source can reuse [explicit modules](preprocessing.md) across diagram
families. JSON preprocessing preserves authored entries and duplicates when
counting, listing and editing keys. It retains explicit scalar types and
authored order through patches and merges.
The preprocessor carries physical source and include locations
into the compiler. Canonical JSON carries the resulting UML elements.
[Configuration fragments and envelopes](source-configurations.md) supply
ordered defaults and named documents through SDK, CLI and MCP.

[Graph notes](graph-notes.md) provide measured Comment bodies across graph sheets.
[External workflow notes](workflow-nested-swimlanes.md#comments-outside-the-lanes) attach to whole lanes, spanning partitions, actions and relationships.
[Boundary style selectors](workflow-nested-swimlanes.md#style-lanes-and-local-partitions) distinguish arranged lanes from local partition headers and outlines.
[Owned workflow notes](workflow-nested-swimlanes.md#comments-owned-by-another-lane-or-partition) retain their lane and partition owners across those targets.
[Compact workflow notes](workflow-nested-swimlanes.md#notes-in-compact-activity-and-flowchart) include attached and floating inline or multiline bodies, paint and reusable note style qualifiers. [Stencil notes](workflow-actions.md#notes-on-workflow-stencils) use visible signal and timer outlines.
[Ordered classifier compartments](classifier-compartments.md) place named attribute, operation and prose sections in authored order.
[Classifier member links](member-links.md) attach relationship ends to visible rows.
[Generic classifier captions](generic-classifier-captions.md) preserve authored parameter labels and spacing.

[Measured graph layout options](graph-layout-options.md) include logical spacing,
structural sheet orientation, bundled Graphviz, and the [host-supplied Smetana](smetana.md) provider.
[Inline relationship captions](inline-edge-captions.md) place measured text in a connector.
[Relationship rank controls](edge-ranking.md) keep visible return arrows independent of node ranking.
[Invisible layout groups](layout-groups.md) keep existing graph nodes close while preserving their owners.
[Empty workflow positions](workflow-anchors.md) support invisible placement and displayed jumps in Activity, Interaction Overview and Flowchart.
[Compact while and repeat loops](workflow-loops.md) preserve body guards, returns and exits in Activity and Flowchart.
Canonical unconnected decision captions share measured rendering in the three workflow families.
[Compact conditional chains](workflow-conditional-chains.md) preserve authored fallback flows and support the global `useVerticalIf` preference.
[Local workflow containers](workflow-local-containers.md) group actions in measured frames without changing their flows.
[Switch cases](../examples/source-workflow-switch.ink) share one decision and preserve branch-local finals.
[Parallel workflow branches](workflow-parallel-branches.md) retain measured fork, join, merge and split junctions and connector circles.
Canonical split, split-merge and synchronization shapes share the workflow layout.
[Branch termination](../examples/source-workflow-termination.ink) preserves the active arm’s last instruction and its siblings’ continuation.
[Typed workflow action and object glyphs](workflow-actions.md) preserve signal sending, event acceptance and ObjectFlow endpoints.
[Balanced compact-interface captions](interface-caption-space.md) reserve upper clearance around measured glyphs.
[Graphviz installation views](diagnostic-views.md) render a live check of the bundled or configured provider.

Class relationship endpoints are model IDs. Diagram direction and edge layout
preferences describe placement. The renderer uses bundled Kalam for both label
measurement and SVG text. The `seed` field controls the repeatable sketch strokes.
[Base appearance](../examples/base-appearance.json) shows Blueprint sheet paint and contrasting ink.
[Component notation](component-notation.md) selects tabbed, icon or plain Component views through reusable style rules.
[Caption tab stops](text-tabs.md) use the active face to position the text after a tab.
[Caption insets](text-padding.md) reserve clearance around the measured text block.
[Document frame corners and shadows](document-frame-shapes.md) use the measured caption outline.
[Monospaced spans](monospaced-fonts.md) can select their own portable font family.
[Class font sizes](font-sizes.md) describe the ordinary caption and stereotype fallback rules.
[Drawing preference](handwritten.md) controls the default pen independently of the selected theme.
[Compact base appearance](../examples/base-theme-source.ink) selects Chalk for a Sequence diagram.
[Dark color scheme](../examples/dark-color-scheme.json) shows a neutral dark page and conditional classifier captions.
[Scheme-specific style rules](../examples/scheme-style-rules.json) select page and relationship paints together.
[Compact dark media colors](../examples/source-media-colors.ink) share conditional page, title and relationship paint through the canonical model.
[Shared structural element colors](../examples/structural-element-colors.ink) preserve the specific arrow paint across both schemes.
[Conditional graph heads](../examples/media-graph-heads.ink) show captured ordinary and dark paint alongside a direct arrow color.
[Scoped caption links](../examples/scoped-link-paint.json) show independent inline colors and underlines.
[Dashed link captions](../examples/hyperlink-dash.json) preserve UML’s solid static-member underlines.
[Compact underline styles](../examples/source-link-decoration.ink) set separate dash and gap lengths on a title and message.
[Inherited underline styles](../examples/root-link-decoration.ink) combine root and element scopes with a later global skin width.
[Stereotype-qualified links](../examples/qualified-link-skin.ink) keep a Class caption’s link paint separate from ordinary settings.
[Compact link colors](../examples/source-link-colors.ink) select inline colors by role and scheme.
[Responsive SVG colors](../examples/responsive-colors.json) pairs measured light and dark diagrams, with a shared viewport for the SVG and its static fallback.
[Canonical color modes](../examples/canonical-color-mode.json) project measured paints into grayscale or reverse grayscale with retained source colors.
[Compact monochrome mode](../examples/source-color-mode.ink) shows a final global setting after authored lifelines and messages.

See the [Class inputs](../examples/class.json) and [rendering example](../examples/class-svg.mjs).

Class text supports plain declarations, quoted labels with aliases, bare
associations, generalization in either spelling direction, and the optional
`@startuml` / `@enduml` envelope. The text equivalent of the canonical
example lives in [class.ink](../examples/class.ink).
Compact Class also supports [classifier visibility](classifier-visibility.md),
[leading-dash names](source-leading-dash-names.md) and
[dotted associations](source-compact-dotted-relationships.md).
[Compact visibility icon settings](source-visibility-settings.md) set the
diagram glyph size and apply root or visibility-specific paint.
Classifiers and Objects can carry [ordered stereotype labels](../examples/classifier-labels.ink)
after their source name or alias.
Compact [URL directives](../examples/class-url-directives.ink) link
an earlier declaration or reference and record the updating source location.
[Declaration URL suffixes](../examples/class-url-suffixes.ink) provide
the whole-element link on the declaration itself.
[Relationship URL suffixes](../examples/relationship-url-suffixes.ink)
attach navigation to the relationship while preserving caption links.
[Canonical Sequence links](../examples/linked-sequence-view.json) cover
participant headers and footboxes, message routes and captions.
[Compact Sequence participant URLs](../examples/sequence-participant-urls.ink)
accept declaration suffixes and in-order link updates.
[Compact Sequence message URLs](../examples/sequence-message-urls.ink)
cover self messages, boundary signals and combined-fragment operands.

Sequence text supports participant declarations and aliases, implicit participants,
and ordinary synchronous, asynchronous and reply arrows. See
[the lookup conversation](../examples/sequence.ink).
Use `actor` for a Sequence lifeline with a stick-figure heading. Try the
[locker conversation](../examples/sequence-actor.ink) with the CLI.
An [intentional empty interaction](empty-interactions.md) uses adjacent
UML markers after preprocessing or the canonical `emptyView` flag.

[SVG accessibility text](svg-accessibility.md) can describe the
exported drawing separately from its visible heading.
[Responsive SVG dimensions](svg-responsive.md) preserve measured sizing
for image and print consumers. [Hover strokes](svg-hover.md) provide
browser feedback on drawn paths. [Graph focus](svg-graph-focus.md)
highlights immediate neighbors in a browser. A [Sequence header control](svg-sequence-follow.md)
keeps the initial participant band visible when scrolling.
[Text width samples](svg-text-widths.md) reserve space in the active font.
[CJK captions](cjk-text.md) use bundled subsets in both visual renderers.
[Static font snapshots](font-snapshots.md) capture explicitly supplied TTF and OpenType CFF faces with their legal notices.
[Rectangular Classifiers](font-snapshots.md#style-rectangular-classifiers) measure independently styled headings, stereotype labels and member rows.
Compact Class source supports flat and nested `skinparam` font names for those roles.
[Style blocks](../examples/registered-font-classifier-style.ink) can select Class and Object fonts by role, family and stereotype.
[Association qualifiers](font-snapshots.md#style-association-qualifiers) measure font styles at each owning end.
[Compact qualifier captions](../examples/association-qualifiers.ink) preserve the written owner and can carry separate multiplicity captions.
[Relationship caption styles](font-snapshots.md#style-a-relationship-caption) share the selected font with edge routing.
[Relationship caption visibility](relationship-label-visibility.md) measures optional visibility glyphs beside Graph labels.
[Graph relationship paint](../examples/graph-relationship-style.json) applies
scalar shaft colors, widths and patterns from inline appearance or reusable
class and ID rules. Caption typography uses the same ordered selection.
[Graph relationship gradients](../examples/graph-relationship-gradients.json)
give canonical shafts and marker glyphs independent paint servers and retain
their route geometry and relationship direction.
[Graph endpoint colors](../examples/graph-endpoint-colors.json) show scalar
glyph paint and explicit marker suppression with the semantic ends retained.
[Compact graph endpoint colors](../examples/graph-head-color-source.ink)
demonstrate source-ordered `HeadColor` and `ArrowHeadColor`.
[Visibility glyph paint rules](visibility-caption-paint.md) can select the Graph caption's visibility, edge identity and relationship kind.
[Class and Object visibility glyphs](member-visibility-glyphs.md) render measured row icons with per-owner and per-row configuration.
The same guide covers field and method visibility filters on Object slots and custom member rows.
[Mandatory member markers](mandatory-member-glyphs.md) preserve underlying member ownership and multiplicity.
[Graph relationship classes](../examples/graph-relationship-classes.ink)
show ordered source style groups, scoped head paint and whole-link URLs.
[Graph qualified shaft styles](../examples/graph-qualified-shafts.ink)
show source-time capture of shaft colors, width and dash patterns.
[Graph inline shaft options](../examples/graph-inline-shafts.ink) show
bracketed color, line, width and hidden placement constraints.
[Description arrow options](../examples/description-arrow-options.ink)
show layered source options on a single Component or Deployment pen.
[Graph link paint](../examples/graph-link-paint.ink) shows compact paint
suffixes for independent scalar shaft and caption ink.
[Graph parallel arrows](../examples/graph-parallel-arrows.json) show
width-aware slots, per-shaft paint and endpoint controls on one edge.
[Activity colored arrows](../examples/activity-colored-arrows.ink)
show compact paint, parallel shaft syntax and source separation.
[Package view connections](../examples/package-view-connections.json)
show drawing-only navigation and literal end labels with XMI retention.
[Package source view connections](../examples/package-view-source.ink)
show written end order, layered paint and an explicit dotted Dependency.
[Package outer endpoint views](../examples/package-outer-views.ink)
show physical triangles and an independently bold filled arrow.
[Mixed Package views](../examples/mixed-package-views.ink) show how
the final declaration selects a view connection and literal end labels.
[Package description stencils](../examples/package-description-stencils.json)
show empty and occupied visual scopes with independent UML identities.
[Description prose](../examples/description-box-prose.json) shows measured
section titles, separator strokes, and room for nested Packages.
[Description caption typography](../examples/description-caption-typography.json)
fits measured caption styles inside or beside their stencils.
[Description shape selectors](../examples/description-shape-selectors.json)
scope caption styles to the named silhouettes.
[Typed graph caption typography](../examples/implicit-graph-caption-typography.json)
uses the same styled measurements for implicit UML symbols.
[Compact description fonts](../examples/source-description-shape-fonts.ink)
apply legacy typography aliases on diagram stencils.
[Rectangular description stencils](../examples/description-rectangles.json)
show frame tabs, rounded cards, transparent labels and nested groups.
[File, Folder and Package stencils](../examples/folded-description-stencils.json)
show tab shoulders, fold lines and nested Package identity.
[File, Folder and Package source](../examples/folded-description-source.ink)
shows quoted aliases and nested scopes with a graphical link.
[Polygonal description stencils](../examples/polygonal-description-stencils.json)
show structural Action, Process, Hexagon, and typed Deployment Nodes.
[Polygonal description source](../examples/polygonal-description-source.ink)
shows named stencils and a nested ExecutionEnvironment declaration.
[Curved description stencils](../examples/curved-description-stencils.json)
show Cloud and Queue with measured prose, nesting and route reception.
[Curved description source](../examples/curved-description-source.ink)
shows quoted aliases, nested contents and a typed Artifact.
[Database stencils](../examples/database-description-stencils.json)
show the structural stencil and compact database with independent UML contents.
[Flowchart database](../examples/flowchart-database.json)
shows a cylinder between control-flow steps.
[Flowchart document](flowchart-document.md) displays a written record
with a wavy lower edge and measured flow contacts.
[Database description source](../examples/database-description-source.ink)
shows a graphical Database in a named Folder.
[Stack description source](../examples/stack-description-source.ink)
shows an open rim, a nested File, and a graphical link.
[Storage description stencils](../examples/storage-description-stencils.json)
show nested ovals, measured prose, and retained Package identities.
[Circle and Interface stencils](../examples/circular-description-stencils.json)
show measured external captions and a retained Interface identity.
[Circle and Interface source](../examples/circular-description-source.ink)
shows aliases and independent classifier and graphical roles.
[Implicit Description endpoints](../examples/implicit-description-endpoints.ink)
show a scoped graphical Interface and a bracketed Component.
[Storage description source](../examples/storage-description-source.ink)
shows nested ovals authored with aliases and braces.
[Actor and Person stencils](../examples/people-description-stencils.json)
show exterior captions and the Business Actor mark.
[Use Case stencils](../examples/use-case-description-stencils.json)
show titled prose, the Business Use Case mark, and UML Include.
[Rectangular description source](../examples/description-rectangles-source.ink)
shows compact aliases, occupied braces and written view connections.
[Explicit structural directions](../examples/graph-explicit-directions.ink)
show semantic relationship ends and independent short placement tokens.
[Painted structural directions](../examples/graph-painted-directions.ink)
show independent State Transition placement, thickness and stroke ink.
[State description panes](../examples/state-description-panes.json) show
the compact empty leaf policy and the measured space for authored rows.
[State frame source](../examples/state-frame-source.ink) authors the same
canonical input using local frame braces and `hide empty description`.
[Mixed Package scopes](../examples/mixed-package-scopes.ink) show visual
Component and Artifact scopes written with multiline braces.
[Description outer views](../examples/description-outer-views.ink)
show named Component endpoints and the solid Dependency source default.
[Graph named ends](../examples/graph-named-ends.json) show independent
view markers, endpoint paint and native model preservation.
[Graph extended ends](../examples/graph-extended-ends.json) show the
endpoint catalogue's square, round, crow-foot, barred and half-arrow glyphs.
[Compact interface views](../examples/compact-interface-views.json) show
measured ball and socket glyphs on both ends and within the shaft.
[Compact interface source](../examples/compact-interface-source.ink) shows
end assemblies, middle cuts and independent outer glyphs.
[Compact interface fills](../examples/compact-interface-fills.json) show
per-position scalar, gradient and patterned interiors.
[Logical relationship lengths](../examples/graph-logical-length.json)
show measured rank separation and retained endpoint direction.
[Class compound endpoints](../examples/class-compound-endpoints.ink)
show compact view aliases, two named heads, literal display roles and a
mixed shaft with its logical length.
[Compact Arrow CSS](../examples/graph-arrow-css.ink) supports structural
family scopes and shared shaft and caption defaults.
[SDK paint helpers](../examples/paint-values.mjs) expose color catalogs,
gradient decoding with error offsets, and foreground contrast selection.
They also accept [compact arrow font declarations](../examples/registered-font-relationship.ink).
[Native business notation](../examples/business-description-source.ink)
covers slash declarations, typed Use Case links and graphical
Description links.
[Implicit Use Case Actors](../examples/implicit-use-case-actors.ink)
show the graphical Actor silhouette alongside typed Actors and use cases.
[Plain Actor and Use Case captions](../examples/use-case-caption-metrics.json)
show measured fallback text and independently painted silhouettes.
[Boundary, Control and Entity stencils](../examples/robustness-description-stencils.json)
show passive Description icons, circle reception and exterior captions.
[Collections stencil](../examples/collections-description-stencil.json)
shows paired faces and a graphical connection below the heading area.
[People and robustness source](../examples/people-robustness-description-source.ink)
shows the native stencils and typed Package scope with graphical links.
[Description stereotype source](../examples/source-description-stereotypes.ink)
shows native qualifiers, a reverse alias and a quoted relationship endpoint.
[Classifier notations](../examples/classifier-notations.json)
show canonical Entity, Protocol and Record boxes with derived and authored spots.
[Entity classifier source](../examples/entity-classifier-source.ink)
shows a scoped Entity with class members and a derived spot.
[Qualified-name lookups](../examples/qualified-name-lookups.mjs) resolve namespaced nodes through exact paths and return short-name candidates in diagram order.
[Compact namespace view](../examples/compact-namespace-views.json) measures a joined caption while retaining original package IDs and XMI containment.
[Namespace source](../examples/source-namespace-scopes.ink) gives nested Class declarations qualified paths through a named namespace scope.
[Qualified namespace source](../examples/source-qualified-namespace-scopes.ink) opens multiple dotted paths with one shared root and restores the surrounding scope on close.
[Scoped short names](../examples/source-scoped-short-names.ink) keep repeated aliases and relationship endpoints distinct across package scopes.
[Qualified endpoint source](../examples/source-qualified-namespace-references.ink) binds explicit relative and root paths to declared models before drawing the arrow.
[Qualified classifier source](../examples/source-qualified-classifiers.ink) creates package ancestors and retains the leaf caption, members and dependency.
[Implicit qualified endpoints](../examples/source-implicit-qualified-endpoints.ink) reuse the relationship identities when declarations later add members or choose Interface notation.
[Namespace separator defaults](../examples/source-namespace-separator-defaults.ink) switch between literal dotted names and qualified paths in source order.
[Configured namespace separators](../examples/source-configured-namespace-separators.ink) bind declared and implicit paths using punctuation or supported Unicode separators.
[Namespace compaction pragma](../examples/source-namespace-compaction-pragma.ink) uses the final source separator for the joined drawing caption while retaining the semantic model.
[Unqualified relationship endpoints](../examples/source-unqualified-name-resolution.ink) select local, root or unique short names and create a local endpoint for ambiguous reads.
[Qualified member controls](../examples/source-qualified-member-controls.ink) bind namespaced classifiers at the command and apply the visibility rule to the selected compartment.
[Qualified whole-element controls](../examples/source-qualified-whole-controls.ink) bind an unquoted name in its lexical scope after declaration, using the completed diagram's separator.
[Compact terminal directions](../examples/source-compact-terminal-directions.ink) retain relationship endpoints and report the direction prefix consumed at a bare target.
[Stereotype lookups](../examples/stereotype-lookups.mjs) retain the authored selection names and printed delimiter choices.
[Classifier notation source](../examples/classifier-notation-source.ink)
shows the native boxes with members and retained Class and Interface roles.
[Classifier spots](../examples/classifier-source-spots.ink)
show the native custom glyphs, authored colors and ordered captions.
[Classifier spot styles](../examples/classifier-spot-style.json)
show reserved header geometry and independently authored ring and glyph paint.
[Classifier member views](../examples/classifier-member-views.json)
show ordered heading and compartment controls with stable member addresses.
[Compact Class member controls](../examples/classifier-member-source.ink)
show source-ordered filters by visibility, quoted identity, and stereotype.
[Compact member kind overrides](member-presentation.md)
show explicit display roles and overlapping Object slot filters.
[Whole graph element views](../examples/graph-element-views.json)
show hidden placement and removed relationships with shared semantic data.
[Compact whole-element controls](../examples/graph-element-source.ink)
show forward aliases and drawing changes without editing the Class records.
[Port and tag views](../examples/graph-tag-port-views.json)
show shared tag selectors and explicit Port ownership in a Component view.
[Unlinked graph views](../examples/graph-unlinked-views.json)
show ordered removal, scoped connectivity and an explicitly restored node.
[Tagged Class source](../examples/graph-tagged-source.ink)
and [Port view source](../examples/graph-port-view-source.ink) show native view selection.
[Scoped mask and retained frames](../examples/graph-ancestor-mask.json)
show a visible scope outline with its contents omitted from the layout.
[Native Class scope](../examples/class-ancestor-mask-source.ink)
and [native State scope](../examples/state-ancestor-mask-source.ink) show source masking and retained State outlines.
[Notation exclusions](../examples/graph-notation-exclusions.json)
show a compact Interface and JSON panel retained by an ordered view rule.
[Object Map panels](../examples/object-map.json) show ordered keys,
spanning rows, and explicit empty values.
[Compact Map source](../examples/object-map-source.ink)
shows aliases, literal rows and key replacement.
[Map row endpoints](../examples/map-entry-endpoints.json)
show a relationship anchored to measured key rows in two tables.
[Compact Map row links](../examples/map-entry-source.ink)
show explicit keyed source and destination ends.
[Inline Map row links](../examples/map-inline-edges.ink)
show spanning cells that lead to declared elements.
[Sequence spot styles](../examples/sequence-spot-style.json)
show measured marks in participant headings and footboxes.
[Actor silhouettes](actor-silhouettes.md) preserve Actor identity and
connection points across the Use Case and Sequence views.
[Compact Actor silhouettes](../examples/source-actor-silhouette.ink)
apply the same choice to repeated headers and footboxes.
[Relationship and message paint](edge-style-contract.md) exposes the shared
schema and Graph endpoint paint.

PNG is available for each family in the table. SVG is the source scene for PNG,
and PNG scale changes the pixel dimensions of that scene.
[Braille PNG](braille-png.md) projects the same measured diagram through
fixed caption cells and dotted connector geometry.

The families offer the `inkstick` and `excalidraw` rendering backends for SVG
and PNG. Each backend carries its own font measurements into layout and paint.
The SVG scene can also be converted into editable Excalidraw objects, with
localized artwork for paints the editor cannot represent directly.
[Editable scene walkthrough](excalidraw-scenes.md)

Class diagrams also produce offline HTML classifier documentation with
canonical member and relationship data. [Class catalogs](html-catalogs.md)

The stdio MCP server exposes notation discovery, diagram schema, validation,
and SVG/PNG rendering for the registered diagram families. It also exposes
State SCXML and drawing XMI. Drawing XMI covers Class, Object, Sequence,
State, Component, Package, Deployment and Use Case with selected typed
carriers and passive annotations.
[Drawing XMI](drawing-xmi.md) · [State SCXML](statechart-export.md)

Class JSON and the builder accept structured and literal attribute and
operation rows, visibility markers, abstract and static modifiers, and
separate body and constraint compartments. Classifier headers can show template
parameter labels inline or in a measured dashed box. AssociationClass boxes
attach to binary Association paths or n-ary diamonds with an undirected
dashed line. [Workshop enrolment](../examples/association-class.json)
Qualified ends display their rows on measured boxes attached to the
Association path. [Route lookup](../examples/association-qualifiers.json)

Class text supports inline or multiline member blocks and `ClassID : member`
rows. A standalone closing brace ends a multiline block. Recognized visibility,
static and abstract modifiers lower to structured model fields.

Class relationships include directed associations, aggregation, composition,
generalization, realization, and dependency. Text accepts the simple
spelling in either direction and an optional caption after `:`. The
[relationship example](../examples/class-relations.ink) shows a composition and
a generalization.
Quoted captions map to their canonical Association cardinality or display role at each end.
[Compact relationship end captions](relationship-ends.md)
Class and Interface declarations also accept comma-separated source
`extends` and `implements` clauses, including an ordinary member body.
[Classifier inheritance clauses](classifier-clauses.md) Paired declarations also support
flat Maps and long-form Association diamonds.

Object text supports ordinary instance declarations, aliases and literal slot
rows. An inheritance-style arrow on an instance is a link with display
notation. Class and Object source can also declare ordered JSON data with
multiline object entries and panel backgrounds. [Object source example](../examples/object.ink) · [Compact JSON source](json-data.md)
[Object association junction](object-association-junctions.md) connects
several named instances through a shared diamond.

Canonical Class and Object sheets can combine structural and flat State
views with `mixedView: true`. [Mixed structural views](mixed-structural-views.md)

Package JSON and the builder support package scopes and nested Class
children. The measured frame keeps its heading above its contents and routes
dependencies both within scopes and across their borders.
[Package stencil views](package-stencil-views.md) keep ownership and
Dependency ends across eight visible presentations.
[Hidden Package frame](../examples/hidden-package-frame.json)
retains child placement and virtual bounds for dependencies.
[Compact PackageStyle](../examples/source-package-style-capture.ink)
chooses the default before the first multiline structural scope.
[Compact Package shape labels](../examples/source-package-shape-labels.ink)
choose an individual stencil and preserve earlier ordinary captions.
[Compact hidden Package frames](../examples/source-package-frame-suppression.ink)
retain virtual dependency bounds and locate the native rendering warning.

Package text accepts named and aliased package scopes, nested declarations and
dependencies between declared IDs. A nested class retains a logical
`qualifiedName` alongside its frame `parent`. See the
[Package text example](../examples/package.ink).

Canonical Package diagrams also support explicit `import` and `merge` edges.
Use `showKindLabel: false` to suppress a keyword while retaining a custom
caption. The [relation example](../examples/package-imports.json) shows
both kinds.

Class and Package declarations support rectangular Interface, Enumeration
and DataType classifiers. Enumeration literals keep their order in the
displayed compartment. See the [classifier example](../examples/classifiers.ink).

Component JSON and builders support Component, Artifact, Interface and Package
nodes, compound component frames, dependency and realization edges, and the
`uml1`, `uml2` and `rectangle` component views. The
[component example](../examples/component.json) exercises all three views.

The compact Component reader accepts component blocks, bracket aliases,
artifacts in `diagram component`, and connector and dependency shafts. The
[component source example](../examples/component.ink) links a nested component
to a queue with a solid dependency shaft.

Component views accept named provided and required interface symbols, and
Class views can draw an Interface realization as a lollipop. Routes attach to
the circle or socket and reserve space for its label. See the
[component interfaces example](../examples/component-interfaces.json).
Compact text accepts `interface` and `()` declarations for provided
interfaces. Try the [invoice service](../examples/component-provided.ink).
Class source can also place a [separate anonymous interface](lollipop-reading.md)
with a plain stem at an existing owner.

Composite Structure JSON and builders support nested Class, Component and
part boxes with connectors and delegation. A Class frame reserves its own
measured member compartments before laying out the parts. See the
[parcel sorter example](../examples/composite-structure.json).
The [port example](../examples/composite-ports.json) links a supplied port to a
component boundary and delegates it to an internal part. Ports can share local
IDs across different owners, and ELK keeps their requested boundary sides.
[Presentation boundary anchors](boundary-ports.md) attach visual routes to
packages, artifacts and supported drawing stencils.
The [compact boundary anchor example](../examples/compact-boundary-anchors.ink)
uses aliases on graphical routes to a visual container's owned anchor.
Use [port caption styles](font-snapshots.md#port-captions) to control the size,
color and slant of captions. Named labels can use inline captured faces.
The [painted port example](../examples/painted-ports.json) uses an outline
rule and independent inline fills while retaining the two boundary anchors.
Compact [Component](../examples/component-owned-ports.ink) and
[Deployment](../examples/deployment-owned-ports.ink) source accept
owned `port`, `portin` and `portout` declarations and alias-based connections.
Source CSS `port` selects the caption size, color and slant with optional
diagram scope and [paints the square](../examples/compact-painted-ports.ink)
through `BackgroundColor` and `LineColor`.
The [inline paint example](../examples/inline-painted-ports.ink) overrides
the square fill or outline on the declaration itself.
[Port declarations](../examples/port-metadata.ink) also preserve tags
and ordered stereotype metadata. [Nested CSS selectors](../examples/port-stereotype-styles.ink)
paint ports and captions by stereotype.
Canonical [port links](../examples/linked-ports.json) use measured square
and caption hit areas in SVG, PDF and PNG image maps.
[Compact port URLs](../examples/port-source-urls.ink) admit declaration
suffixes and URL directives with a warning. Inline caption links stay active.
[Diagram hyperlink options](../examples/hyperlink-options.json) set a shared
relative prefix and SVG target, and style inline link text.
[Source hyperlink settings](../examples/source-link-options.ink) lower
the SVG browsing context, hyperlink ink and underline to the canonical options.
[Source hyperlink prefixes](../examples/source-link-prefixes.ink)
capture the first owner prefix and the final prefix for captions.
[Graph nodes and relationships](../examples/linked-class-view.json)
can carry owner links on their measured drawings and captions.
[Typed Class members](../examples/linked-class-members.json) can link an
attribute or operation caption independently of its classifier.
[Compact member URLs](../examples/class-member-urls.ink) give a Class,
Interface, DataType, or Object row a destination using `[[[URL]]]`.
Component and Composite Structure support assembly connectors with compact
ball and socket marks or separately named interface nodes.

Deployment uses cube-shaped devices and execution environments. Model the
hosting scopes with `parent` and retain dependency direction independently of
placement. See the [parcel tracking example](../examples/deployment.json).
The [compact version](../examples/deployment.ink) supports `node` and
`artifact` blocks and the `<<executionEnvironment>>` qualifier.
The [binding example](../examples/deployment-bindings.json) declares a
Deployment and a Manifestation with validated role identities and default
captions. See [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF), §§19.2–19.3.

The compact Activity reader accepts ordered actions, multiline captions and
the `start`, `stop`, and `end` boundary statements. See the
[pickup workflow](../examples/activity.ink).
Activity and Flowchart text also accept nested `if`, `else` and `endif`. The
predicate's inside caption and the guards have explicit canonical fields.

Sequence JSON and the builder support creation and destruction messages,
including a moved creation header and a destruction cross. A found sender
or lost receiver appears as a filled dot. A boundary endpoint supplies an
explicit view connection. These ends share the known participant's row
without adding lifelines.
[Parcel pickup and audit](../examples/sequence-message-ends.json)

Use the [external Sequence builder helpers](sequence-boundary-builder.md)
to author the same MessageEnds as compact arrows and canonical JSON.

Sequence supports ordered operand frames and passive InteractionUse references.
Use `mainframe` for the Interaction heading and `fragment` for an operator
with one or more ordered operands and optional guards. Reference boxes span
their selected lifelines.
[Compact participant boxes](../examples/sequence-box-source.ink) gather
existing participant IDs and preserve the declaration order of nested scopes.

[Parcel handoff Sequence](../examples/sequence-operands.json)
[Sequence frame typography](sequence-frame-typography.md) measures the
heading, detail, and guard captions with their assigned faces.
[Global and scoped Group styles](../examples/sequence-group-family-scopes.ink)
show a Sequence override while preserving partition appearance.
[Compact Reference and Mainframe styles](../examples/sequence-reference-mainframe-style-source.ink)
assign separate appearances to the outer heading, reference body, tab and caption.
[Legacy Sequence frame paints](../examples/sequence-legacy-frame-style.ink)
apply the group and reference aliases to the same measured surfaces.
[Canonical Sequence reference links](../examples/linked-sequence-references.json)
cover the measured frame and preserve independent inline links and page selection.
[Compact Sequence reference links](../examples/sequence-reference-urls.ink)
accept a whole-frame URL on both inline and multiline headers.
[Centered Sequence notes](../examples/sequence-centered-notes.json) span
one or more participant headers or the full view and support whole-note links.
[Side Sequence notes](../examples/sequence-side-notes.json) reserve space
between participant columns or outside the outermost lifelines.
[Top-aligned Sequence notes](../examples/sequence-aligned-notes.json)
share one row and leave clearance for the tallest caption.
[Compact centered notes](../examples/sequence-note-source.ink) lower
`note over`, `note across`, shaped blocks, alignment and header URLs.
[Compact side notes](../examples/sequence-side-note-source.ink) select
a named participant or inherit the preceding message's participants.
[Sequence note appearance](sequence-note-appearance.md) covers inline
backgrounds, measured typography and shape- or class-selected rules.

Sequence can display different send and receive rows through a named spacing
point. An Execution interval can identify its start and finish with a shared
key. Both features preserve authored occurrence order and use measured rows.
[Delayed confirmation](../examples/sequence-receive-rows.json)
[Compact Sequence execution spans](../examples/sequence-execution-source.ink)
lower `activate` and `deactivate`, with displayed order for spans
that carry across a fragment operand.
[Painted Sequence executions](../examples/sequence-execution-paints.json)
retain each opening event's fill, outline and dash on the selected pages.
[Compact execution colors](../examples/sequence-execution-color-source.ink)
accept named and hexadecimal colors on the opening `activate` statement.
[Compact Lifeline destruction](../examples/sequence-destroy-source.ink)
ends executions and the participant's axis at an authored interaction row.
[Sequence footbox settings](../examples/sequence-hidden-footboxes.json)
can hide the repeated participant row in a diagram and its logical pages.
[Compact footbox selectors](../examples/sequence-footbox-source.ink)
lower `hide footbox` and `show footbox` to the same canonical view.
[Unlinked participant selection](../examples/sequence-hidden-unlinked.json)
draws used Lifelines across logical pages and preserves the canonical roster.
[Compact unlinked selectors](../examples/sequence-unlinked-source.ink)
select the same roster through `hide unlinked` and `show unlinked`.
[Sequence participant order](../examples/sequence-participant-order.json)
sets visual Lifeline placement independently of the authored message directions.
[Compact participant order](../examples/sequence-participant-order-source.ink)
reads the rank after a participant's name or alias.
[Sequence participant stereotypes](../examples/sequence-participant-stereotypes.json)
measure their rendered captions in headers and footboxes with view placement controls.
[Sequence participant spots](../examples/sequence-participant-spots.json)
paint a colored one-character marker beside the caption in each header and footbox.
[Sequence participant symbols](../examples/sequence-participant-symbols.json)
use Boundary, Control and Entity heads with corresponding creation attachment points.
[Sequence collections](../examples/sequence-collections.json)
use layered cards and a measured caption on one Lifeline.
[Sequence storage participants](../examples/sequence-storage-heads.json)
use Database and Queue cylinders with measured captions and creation anchors.
[Compact Sequence participant kinds](../examples/sequence-participant-kinds-source.ink)
use the same role geometry and canonical participant IDs.
[Compact Sequence type marker](../examples/sequence-type-marker.ink)
records the authored type location and keeps the canonical message flow.
[Compact Sequence display names](../examples/sequence-display-names-source.ink)
keep numeric and Unicode captions and give them stable canonical IDs.
[Bare Sequence endpoints](../examples/sequence-bare-endpoints.ink)
resolve declared aliases and infer captions for new numeric, Unicode and qualified names.
[Compact participant spots](../examples/sequence-participant-spots-source.ink)
read the marker and its color from a stereotype group's opening prefix.
[Class](../examples/class-stereotype-delimiters.json) and
[Sequence head backgrounds](../examples/participant-head-background.json) repeat participant colors on measured headers and footboxes.
[Sequence head fills](../examples/participant-head-fill.json) carry solid, patterned and transparent shapes to headers and footboxes.
[Sequence head outlines](../examples/participant-head-outline.json) support line width, dashes and gradients on participant symbols.
[Sequence caption typography](../examples/participant-caption-typography.json) measures selected fonts, wrap widths and linked text in repeated headers.
[Sequence stereotype typography](../examples/participant-stereotype-typography.json) inherits the participant caption face and applies per-row overrides.
[Sequence participant style rules](../examples/participant-style-rules.json) scope silhouette paint and captions through canonical selectors.
[Compact participant fonts](../examples/source-participant-fonts.ink) lower legacy caption and stereotype typography to canonical selectors.
[Compact shape fonts](../examples/source-participant-shape-fonts.ink) select individual Sequence silhouettes and their stereotype captions.
[Participant CSS fonts](../examples/source-participant-css-fonts.ink) set both caption rows and preserve the order of stereotype qualifiers.
[Shape CSS fonts](../examples/source-shape-css-fonts.ink) style shared participant and Description silhouette roles.
[Compact participant backgrounds](../examples/source-participant-background.ink) retain authored colors alongside order and owner links.
[Canonical participant headers](../examples/canonical-participant-header.json) support multiline captions, compact empty displays and solid underlines.
[Compact participant headers](../examples/source-participant-header.ink) lower bracketed caption rows and empty displays to the canonical header field.
[Compact participant underlines](../examples/source-participant-underline.ink) apply the final global caption setting to repeated heads and footboxes.
[Sequence](../examples/sequence-stereotype-delimiters.json) captions take
a diagram-wide default delimiter and can specify individual overrides.
[Compact Class](../examples/class-guillemets-source.ink) and
[compact Sequence](../examples/sequence-guillemets-source.ink) set the default
with the global `skinparam guillemet` property.
[Compact Sequence angle labels](../examples/sequence-angle-padding-source.ink)
retain authored caption padding in the canonical model.
[Compact Class angle labels](../examples/class-angle-padding-source.ink)
retain the authored spelling and track the classifier caption location.
[Compact participant stereotypes](../examples/sequence-participant-stereotypes-source.ink)
read ordered `<<name>>` caption groups before rank and owner links.
[Compact stereotype view controls](../examples/sequence-stereotype-controls-source.ink)
set global visibility and the header placement fixed by the first participant.

A categorical Timing track can contain explicit gaps and hidden spans.
Gaps preserve the authored time range with a dashed trace. Hidden spans
leave the same time range clear. Solid state traces resume at the next
authored change.
[Observer coverage](../examples/timing-gaps.json)

Compact Timing source declares robust tracks and assigns states before or after
an absolute numeric cursor. Bare initial assignments have their own display
segment before the ruler. Explicit state catalogs fix the row order.
[Cold storage monitor](../examples/timing-categorical.ink)

Numeric cursors support relative offsets and named anchors. A source can select
tracks and define their state changes a track at a time. The ruler can show just
the authored points or be hidden.
[Backup pump handoff](../examples/timing-anchors.ink)

Compact messages and same-track duration constraints use absolute or relative
track endpoints. A message can return to its own track at the same instant.
[Interlock handoff](../examples/timing-handoff.ink)

Compact point notes have inline or multiline bodies. Captions after state
assignments share the assigned timestamp and display as plain text.
[Cooling inspection](../examples/timing-inspection.ink)
[Canonical Timing note links](../examples/timing-note-links.json) bind a
measured callout to one destination and preserve separate inline links.
[Timing track headings](timing-track-headings.md) support measured
typography, scoped styles and clickable heading text.
[Timing track panels](timing-track-panels.md) group a heading and its
signal under a shared background.
[Timing signal paint](timing-signal-paint.md) controls shared strokes
and ribbon faces, with an override on an individual sample.
[Timing signal captions](timing-signal-captions.md) measure value labels
with shared typography and per-sample ribbon captions.
[Timing ruler styles](timing-ruler.md) control tick captions and the
horizontal ruler while preserving authored times.
[Timing plot guides](timing-plot-guides.md) style the vertical time
guides independently of the ruler and track geometry.
[Canonical Timing note styles](timing-note-styles.md) apply scoped text
and folded callout paint while retaining the authored attachment.
[Timing message paint and links](timing-message-style.md) apply shared
shaft, arrowhead and caption styles to measured message occurrences.
[Timing constraint paint](timing-constraint-styles.md) applies shared
stroke and caption styles to same-track durations and cross-track paths.
[Timing duration bands](timing-duration-bands.md) pack disjoint spans
under the earlier participating track and give overlapping captions room.

Timing highlights can label and paint a period across all tracks. An
instant highlight marks a single boundary.
[Highlight caption styles](timing-highlight-captions.md) measure distinct
font and color choices before packing overlapping captions.
[Pump acceptance windows](../examples/timing-windows.ink)

Explicit Timing scale ties plot width and automatic ruler intervals to
time units. Export sizing applies independently.
[Bearing test phase](../examples/timing-scale.ink)

Concise and rectangle tracks show states as cells on a single band.
The first and last instants can have visible cells without adding time.
[Command queue handoff](../examples/timing-ribbons.ink)

[Compact signal declarations](../examples/timing-track-source-appearance.ink)
use a hidden style class and separate optional panel background.
[Compact Timing note classes](../examples/timing-note-source-classes.ink)
select note paint while retaining the track and current time.

Binary tracks use two levels. Source accepts the words `low` and `high`
or the digits `0` and `1`. Canonical JSON also represents explicit missing
spans with hidden or gap values.
[Cabinet switch readings](../examples/timing-binary.ink)

Categorical and binary tracks preserve ambiguity as multiple possible states.
Line signals show a bounded band, and ribbon cells show a caption.
[Startup observations](../examples/timing-uncertainty.ink)

Compact ribbon intervals accept separate background and outline paint.
Robust uncertainty bands accept a background. Other interval color hints
produce located diagnostics.
[Changeover indicators](../examples/timing-paints.ink)

Analog tracks interpolate numeric setpoints and accept a declared range,
track height and amplitude ticks. Point annotations use the interpolated value.
[Chamber temperature check](../examples/timing-analog.ink)

Canonical periodic clocks derive levels from their period, pulse, phase
offset and onset. Very dense clocks display a bounded envelope.
[Sampling clocks](../examples/timing-periodic.json)

Compact clocks show their cycle strokes and support `@CLOCK*INDEX` references.
Phase offset places the waveform independently of the reference coordinate.
[Conveyor sampling cycles](../examples/timing-clock.ink)

Elapsed `@H:mm:ss` coordinates are normalized to seconds and retain their
elapsed captions on the ruler. The same coordinates work on linked endpoints.
[Extraction cycle](../examples/timing-elapsed.ink)

Calendar coordinates denote UTC civil days. The ruler uses date captions
from either its default pattern or an explicit authored pattern. Set an
IANA zone to display the instants in local time.
[Pump seal observation week](../examples/timing-calendar.ink) · [Overnight inspection](../examples/timing-display-zone.json)

The preprocessor shares the calendar pattern implementation and lets
authors choose its locale, zone and clock. Its expansion yields ordinary
text consumed by the selected diagram family.
[Preprocessing clock and calendar](runtime-functions.md)

Timing notes anchor to authored track and time points. Manual ruler ticks
can use exact labels independent of their plotted coordinates. The renderer
measures the captions and stacks intersecting labels when needed.
[Exact caption example](../examples/timing-exact-captions.json)

Typed native declarations cover the structural subset described in the
[native authoring guide](native-js-authoring.txt). They use qualified native
roles for associations, template formals and Profile applications.

The [terminal text exporter](terminal-text.md) renders all diagram families
to ASCII or Unicode cells using shared drawing geometry.

Canonical diagrams can opt in to [Creole inline display](rich-text.md).
[Bitmap sprite captions](../examples/bitmap-sprite-captions.json) use the shared font-relative measurement, bitmap shades and a dedicated vector definition in both renderers.
[Compact bitmap declarations](../examples/source-bitmap-sprites.ink) lower source pixel rows and packed dimensions to canonical snapshots with physical row locations.
[SVG sprite captions](../examples/svg-sprite-captions.json) retain fractional viewports, isolated local SVG references and backend-specific bundled font outlines.
[Compact SVG declarations](../examples/source-svg-sprites.ink) capture a complete XML resource and map syntax and static-image diagnostics to the authored rows.
[Open Iconic captions](../examples/open-iconic-captions.json) measure and paint built-in vector icons with optional color, scale, and links.
The [compact Open Iconic catalog](../examples/source-open-iconic-catalog.ink) renders all names with the upstream copyright and license.
[Emoji captions](../examples/emoji-captions.json) draw original Twemoji paths inline, with artwork credit and license metadata in SVG.
[Emoji palette variants](../examples/emoji-palette.json) include grayscale and HSLuv tinting while preserving visible tones and source opacity.
Standalone PNG and PDF exports carry the complete Twemoji license in their own passive metadata.
EPS, LaTeX and Visio XML retain the same credit, and HTML carries it in the graphic overview.
[Compact emoji discovery](../examples/source-emoji-catalog.ink) draws a standalone, attributed specimen table selected by catalog prefix.
[QR SDK](qrcodes.md) emits Model 2 symbol geometry with the full four-module quiet zone and UTF-8 byte interpretation.
[QR captions](../examples/qr-code-caption.ink) preserve the authored payload and draw one atomic symbol in either rendering style.
[QR member captions](../examples/qr-code-member.ink) retain payload punctuation through Class inference and terminal output.
[Quoted QR captions](../examples/qr-code-quoted-caption.ink) preserve embedded quotes and public display IDs. Print and scene exports retain decodable symbols.
[Mathematics SDK](mathematics.md) makes deterministic glyph outlines and a MathML companion for TeX and AsciiMath expressions.
[Mathematical captions](../examples/math-captions.ink) preserve formula punctuation and align passive vectors to the shared text baseline.
[Math exports](mathematics.md) retain the formula font notice and use readable source labels in terminal output.
[Named child models](subdiagrams.md) keep their own UML edition and resource scope in a bounded canonical tree and render as measured Creole caption artwork.
[Inline image captions](../examples/inline-image-captions.json) embed captured raster and static SVG resources with measured size, shared definitions and optional links.
[Compact inline images](../examples/source-inline-images.ink) resolve authored file and HTTP(S) references at CLI compilation and capture resources for offline playback.
SVG and PNG use the shared measured runs for both rendering styles.

Compact [Sequence branches](../examples/sequence-branches.ink) lower into
canonical CombinedFragments and ordered operands. Explicit page breaks
inside operands retain their positions.

[Measured Sequence frames](../examples/sequence-frame-geometry.json)
reserve tab, guard and operand bounds in authored order.
[Full-width Sequence partitions](../examples/sequence-partitions.json)
keep their centered headings and ordered body through nested frames.
[Compact Sequence partitions](../examples/sequence-partitions-source.ink)
read one literal heading and preserve the nested event locations.

The [Sequence mainframe](../examples/sequence-mainframe-geometry.json)
measures its authored tab above the Interaction and spans each
selected logical page.
[Sequence group sections](../examples/sequence-sections.json) label
parts of an ordered group and keep counters and lifetimes continuous.
[Compact Sequence sections](../examples/sequence-sections-source.ink)
give the same ordered shape to else in a group or partition.
[Sequence frame body paint](../examples/sequence-frame-body-paint.json)
draws authored outlines, fills and seeded patterns on measured frames.
[Sequence frame tab paint](../examples/sequence-frame-header-paint.json)
resolves the heading fill and outline independently of the body.
[Compact Sequence frame paint](../examples/sequence-frame-paint-source.ink)
reads attached tab and spaced body swatches into separate fields.
[Sequence operand and section paint](../examples/sequence-frame-band-paint.json)
uses each measured band to place its own inherited or explicit fill.
[Compact Sequence band paint](../examples/sequence-band-paint-source.ink)
binds a spaced else swatch to its operand or section.
[Sequence guard and section halos](../examples/sequence-frame-guard-halos.json)
preserve readable caption runs across body colors and gradients.
[Sequence dividers](../examples/sequence-dividers.json) draw a measured
caption and body-wide separator while preserving sequence controls.
[Divider paint](../examples/sequence-divider-paint.json)
sets independent rail, badge and band styles on the same measured row.
[Compact dividers](../examples/sequence-dividers-source.ink) keep their
ordered position and the source locations of expanded caption rows.
[Divider typography](../examples/sequence-divider-typography.json)
measures and draws the selected font and resolves conditional color on the badge.
[Divider style rules](../examples/sequence-divider-rules.json) apply
independent defaults to the rails, caption, badge and band.
[Compact divider styles](../examples/sequence-divider-style-source.ink)
lower `separator` CSS and `SequenceDivider` aliases to the same rules.
[Sequence delays](../examples/sequence-delays.json) reserve measured
caption rows and dotted Lifeline intervals across logical pages.
[Delay appearance](../examples/sequence-delay-appearance.json) chooses
caption typography separately from the stroke used during the pause.
[Compact Sequence delays](../examples/sequence-delays-source.ink) retain
ordered pauses, caption alignment and physical source positions.
[Participant Lifeline strokes](../examples/sequence-lifeline-strokes.json)
choose ordinary and paused styles with local event overrides.
[Lifeline style rules](../examples/sequence-lifeline-rules.json) apply
normal and pause defaults by diagram, participant and stereotype.
[Sequence execution defaults](../examples/sequence-execution-defaults.json)
merge shared rules, participant paint and the opening event across pages.
[Compact Lifeline styles](../examples/sequence-lifeline-style-source.ink)
lower CSS roles and legacy aliases into stroke, caption and execution rules.
[Sequence durations](../examples/sequence-durations.json) use named
message send rows, measured interval columns and logical-page continuation.
[Sequence duration appearance](../examples/sequence-duration-appearance.json)
sets caption typography independently from the interval stroke.
[Compact Sequence durations](../examples/sequence-durations-source.ink)
retain the physical locations of both named sending rows and interval ends.
[Sequence duration style rules](../examples/sequence-duration-rules.json)
resolve shared appearance before measuring captions and projecting logical pages.
[Sequence message typography](../examples/sequence-message-typography.json)
applies the selected face, wrap width, ink and alignment to the measured arrow caption.
[Sequence message strokes](../examples/sequence-message-strokes.json)
apply scalar pen settings while preserving message direction and kind.
[Sequence message heads](../examples/sequence-message-heads.json)
select filled, open and notched endpoint glyphs independently.
[Sequence half heads](../examples/sequence-half-heads.json)
preserve top or bottom wings on reversed, slanted and paginated messages.
[Sequence message decorations](../examples/sequence-message-decorations.json)
join circles and crosses to measured shafts while preserving both MessageEnds.
[Compact bidirectional Sequence arrows](../examples/sequence-bidirectional-source.ink)
select both heads on one Message and preserve the authored endpoint and head locations.
[Compact Sequence half heads](../examples/sequence-half-heads-source.ink)
resolve slash and backslash tokens to their measured upper or lower wings.
[Compact Sequence message decorations](../examples/sequence-message-decorations-source.ink)
attach `o` and `x` to semantic message ends while retaining participant names.
[Sequence hidden messages](../examples/sequence-hidden-messages.json)
omit arrow and caption paint while preserving counters, anchors and lifetimes.
[Compact Sequence arrow options](../examples/sequence-arrow-options.ink)
select shaft color, dash and visibility while retaining source positions.
[Compact Sequence slants](../examples/sequence-slant-source.ink)
lower receiving-head pixel shifts while retaining semantic message direction.
[Sequence caption sides](../examples/sequence-caption-sides.json)
place measured captions above or below the complete shaft across logical pages.
[Compact Sequence response captions](../examples/sequence-response-captions.ink)
apply the final response setting to reversed messages and their compact returns.
[Sequence caption alignment](../examples/sequence-caption-alignment.json)
places each measured caption relative to the shaft and aligns its lines separately.
[Sequence caption alignment default](../examples/sequence-caption-alignment-default.json)
sets shared physical or end-relative placement with per-message overrides.
[Sequence message style rules](../examples/sequence-message-rules.json)
resolve rules for placement, measured typography and scalar shaft paint.
[Sequence message style classes](../examples/sequence-message-style-classes.json)
apply reusable presentation classes and omit individual message IDs from
selected rules while preserving the timing anchor and interaction endpoints.
[Compact Sequence message classes](../examples/sequence-message-style-classes-source.ink)
lower trailing groups to the canonical class list and retain each source location.
[Class-qualified Sequence wrapping](../examples/sequence-message-class-width.ink)
captures the width declared before each message and retains a reusable selector.
[Sequence Arrow style classes](../examples/sequence-message-class-style.ink)
capture scalar shaft paint, typography and caption placement per authored row.
An inline arrow color overrides the captured shaft color.
[Sequence message gradients](../examples/sequence-message-gradients.json)
support independent shaft and endpoint paints, inheritance and explicit resets
while preserving the occurrence geometry.
[Compact Sequence gradient source](../examples/sequence-message-gradients-source.ink)
uses the first CSS line color for the shaft and both stops for endpoint glyphs.
A literal inline color resets both gradient paints.
Legacy [Class ArrowColor](../examples/legacy-arrow-color-class.ink) and
[Sequence ArrowColor](../examples/legacy-arrow-color-sequence.ink) follow
authored order and retain their diagram-specific gradient placement.
[Compact Sequence alignment](../examples/sequence-caption-alignment-source.ink)
lowers legacy and arrow CSS alignment to located message rules.
[Sequence caption spans](../examples/sequence-caption-spans.json)
reserve sheet space for long captions while keeping participant columns compact.
[Compact Sequence caption spans](../examples/sequence-caption-spans-source.ink)
apply the final span pragma across logical pages and retain literal note content.
[Compact caption wrapping](../examples/sequence-caption-wrap-source.ink)
uses legacy `maxMessageSize` and `wrapMessageWidth` for compact message and
relationship captions. Scoped CSS `Arrow MaximumWidth` overrides the
legacy width, including an explicit zero for authored line breaks only.

Compact [Sequence reference frames](../examples/sequence-references.ink)
retain their Lifeline selectors, caption text and nested source position.

Compact [Sequence boundaries](../examples/sequence-boundaries.ink) support
omitted ends, `[` and `]` edge markers and short `?` endpoints in both arrow
directions. They lower to canonical external ends and reserve caption
clearance at the selected edge without creating extra Lifelines.

The compact [Sequence create directive](../examples/sequence-create-directive.ink)
marks the next receiving message with a creation lifecycle and retains its arrow kind.
[Shape-led creation](../examples/sequence-typed-create.ink) uses the same
participant shapes, aliases, stereotypes, spots, order and URLs as declarations.
[Created Sequence aliases](../examples/sequence-created-aliases.ink) also
apply the shared declaration modifiers with a default participant shape.
[Lifetime message prefixes](../examples/sequence-lifetime-prefixes.ink)
select canonical create and destroy kinds with semantic arrow direction.
[Sequence lifetime shortcuts](../examples/sequence-lifetime-shortcuts.ink)
add a lifecycle to regular arrows and handle externally bound messages.
[Sequence execution shortcuts](../examples/sequence-execution-shortcuts.ink)
open and close the semantic participants' executions in written order.
[Inline execution fills](../examples/sequence-inline-execution-paints.ink)
apply named or literal colors to the generated activation span.
[Sequence return directives](../examples/sequence-return-directives.ink)
reply to an active call and close its execution in canonical event order.
[Sequence branch returns](../examples/sequence-branch-returns.ink)
keep operand-local call context and retain displayed execution order when needed.
[Automatic activation](../examples/sequence-autoactivate.ink) uses the
authored message arrows to expand calls and replies into execution events.
[Sequence numbering controls](../examples/sequence-numbering-controls.json)
start, pause and resume integer presentation numbers across operands and pages.
[Hierarchical Sequence numbering](../examples/sequence-numbering-fields.json)
keeps exact counts and resets fields to the right of an explicit increment.
[Compact autonumber](../examples/sequence-autonumber.ink) reads settings
and field increments into the same ordered numbering events.
[Fixed Sequence numbering formats](../examples/sequence-numbering-formats.json)
apply DecimalFormat digit, fraction, grouping and affix patterns to scalar counts.
[Compact numbering formats](../examples/sequence-autonumber-formats.ink)
accept double-quoted patterns on autonumber start and resume.
[Scientific numbering](../examples/sequence-autonumber-scientific.ink)
formats scalar counts with exact half-even and engineering exponents.
[Rich counter prefixes](../examples/sequence-autonumber-rich.ink)
measure number styling independently of the message caption.
[Sequence counter captions](../examples/sequence-autonumber-captions.ink)
substitute the most recent count in messages and notes.
[Sequence event caption options](../examples/sequence-numbered-event-captions.json)
can also expand counters in fragment labels, guards and reference frames.
[Localized Sequence numbering](../examples/sequence-numbering-locale.json)
uses explicit locale and currency symbols with exact counter arithmetic.
[Compact territory-based numbering](../examples/sequence-numbering-territory.ink)
uses the source runtime locale and pinned CLDR currency identities.
[Ordered Sequence groups](../examples/sequence-groups.json) frame a
single ordered body with nested notes, messages, controls and groups.
[Sequence group headings](../examples/sequence-group-labels.json)
retain independent secondary text, brackets and passive links.
[Compact Sequence groups](../examples/sequence-groups-source.ink)
read nested group/end blocks and secondary headings with source locations.
[Initial Sequence activation](../examples/sequence-initial-occurrence.json)
uses the measured first interaction row for pre-message controls.
[Canonical self messages](../examples/sequence-self-loop-sides.json)
reserve the chosen side of their Lifeline and join its execution face.
[Left-facing compact self messages](../examples/sequence-left-self-messages.ink)
select the left loop only when both endpoint names resolve to one Lifeline.

[Image maps](image-maps.md) expose measured inline links and passive tooltips
as rectangular HTML areas. The SDK can return the matching PNG and map.

[EPS outline export](eps-export.md) carries physical print points, opaque
vector paths, projected clips and licensed bundled glyph outlines. The
selectable mode embeds bounded Type 3 subsets of those same fonts. Local
compositing preserves translucent areas and embedded resources. Opaque
axial and radial gradients and user-space tiling remain native print paint.

[PDF export](pdf-export.md) combines ordered SVG views in physical PDF
points with bundled fonts, passive hyperlinks, bounded local resources, and
font and source attachments.

[Visio 2003 XML export](vdx-export.md) carries physical drawing scale,
editable vector paths, bundled glyph outlines and opt-in source metadata.

[LaTeX and TikZ export](latex-export.md) emits physical vector paths and
bundled outlined glyphs in a standalone document or embeddable picture.

[Page backgrounds](page-backgrounds.md) accept literal colors or two-stop
gradients across every canonical family, including alpha stops and tiles.

[Page margins](page-margins.md) apply uniform or named logical insets
around measured document regions before physical export sizing.

[Page borders](page-borders.md) add a seeded solid, dashed, or gradient
outline around the full sheet in every canonical family.

[Linked document titles](../examples/linked-document-title.ink) keep caption and body placement stable when link decoration changes.
[Document captions and legends](document-captions.md) add measured
annotations outside the drawing and repeat them across Sequence views.
Ordered notices can appear after headings with individual rules and formats.
Their [canonical styles](document-frame-paints.md) support frame patterns,
conditional text colors, box insets and measured wrapping of prose,
headings, lists, trees, fenced code, rule labels and table cells.

[Document mainframes](mainframes.md) add a measured frame and tab
around the family drawing with body-local coordinates.

[Source catalogs and themes](source-catalogs.md) support supplied theme modules, 44 stock names and theme discovery.
[Named skins](skins.md) support four bundled palettes, complete local defaults, passive stylesheet fragments, and stylesheet variables.
The `inkstick_notations` tool exposes compact syntax, rich caption resources,
and model fields. Pass an `umlVersion` to select the edition before using
its family-specific fields. The SDK's `textCapabilities` lists the compact
reader features and their examples.
