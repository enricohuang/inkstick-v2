# Capture a static font

The SDK can capture a local TrueType or OpenType CFF face as JSON. The
snapshot retains the original bytes and records the requested weight and
italic flag. `fontFace` infers those descriptors from the file header
unless you supply them. `fontFamily` groups different weight and italic
pairs under an authored family name.

```sh
npm run build
mkdir -p output
node examples/font-snapshots.mjs > output/review-fonts.json
```

The example uses Kalam and supplies its full license. For your own fonts,
read the original `.ttf` or `.otf` bytes with Node's `readFile` and include
the license distributed with the file. If omitted, `fontFamily` collects
embedded copyright and license records. You can also supply a `source`
string with the distribution details.

`FontsSchema` checks family names and face descriptors. Family names are
unique regardless of case. `diagram` and `mono` are reserved. You can
capture up to 64 named families and 18 faces per family, with up to
16 million decoded bytes per face and 64 million bytes in the registry.
Use static instances of variable fonts and extract individual faces
from collections before capture.

The snapshot APIs are `fontFace`, `fontFamily`, `FontFaceSchema`,
`FontFamilySchema`, and `FontsSchema`.

## Use a snapshot in a diagram

Add the registry as `fonts` in diagram options or canonical JSON. Match
its name in a document or Classifier `TextStyle.font`, or in a Creole
`<font:Name>` span.
The run uses the chosen face's outlines and measured advances for both
SVG and PNG. Only selected captured faces and their notices are embedded.

```sh
node examples/registered-font-diagrams.mjs class > output/editorial-class.json
node dist/cli.js render output/editorial-class.json -o output/editorial-class.svg
node examples/registered-font-diagrams.mjs sequence > output/editorial-sequence.json
node dist/cli.js render output/editorial-sequence.json -o output/editorial-sequence.png
node dist/cli.js render output/editorial-sequence.json -o output/editorial-sequence.pdf
node dist/cli.js render output/editorial-class.json --format eps:text -o output/editorial-class.eps
```

Each bundled example gives the same captured glyphs to both drawing
styles. Add `--renderer excalidraw` for the second style. Family names
match case-insensitively. Each export assigns a deterministic name to
the selected face from its bytes and style descriptors. This keeps
unrelated drawings with the same authored font name independent.

Use `fontAliases` to give a role a reusable name. The Class example
binds `Review Heading` to `Editorial`. An alias can also target `diagram`
or `mono` for the selected drawing style's primary or monospaced face.
Give the alias a distinct name and point it directly to its target.

```json
{"fontAliases": {"Review Heading": "Editorial", "Code Sample": "mono"}}
```

### Style rectangular Classifiers

Use `element` or `node` rules to supply shared text defaults. Use
`node-header`, `node-member` and `node-stereotype` rules to override
the name, compartment rows and displayed stereotypes separately.
Selectors can scope a rule by diagram family, kind, stereotype name or
node ID. An alternate printed stereotype label leaves its selector name
intact. `style.text` on the node applies to all three roles, and
`headerTextStyle`, `memberTextStyle` or `stereotypeTextStyle` apply last.

```sh
node examples/registered-font-diagrams.mjs classifier > output/dispatch-cards.json
node dist/cli.js render output/dispatch-cards.json -o output/dispatch-cards.svg
node dist/cli.js render output/dispatch-cards.json -o output/dispatch-cards.pdf
```

The `classifier-bundled` example uses the same alias with the bundled
monospaced face. A larger face reserves more room before relationships
are routed. An abstract Classifier or a static member keeps its UML
emphasis when a rule supplies a different face. [OMG UML 2.5.1 §§9.2.4.1, 9.8.4](https://www.omg.org/spec/UML/2.5.1/PDF)

In compact source, `classFontName` selects the Classifier name,
`classAttributeFontName` selects names and compartment rows, and
`classStereotypeFontName` selects the displayed stereotypes. The attribute
font also supplies a qualifier rule in the canonical model.
The `skinparam class` block supports the same roles with shorter keys.
A legacy `<<Tracked>>` qualifier matches stereotype names regardless of
case. Ordinary rules apply in source order, including `defaultFontName`.
[PlantUML Skinparam, Nested and Font color, name and size](https://plantuml.com/skinparam)

```sh
node examples/registered-font-diagrams.mjs classifier-source > output/dispatch-source.json
node dist/cli.js render examples/registered-font-classifier.ink \
  --font Editorial=assets/fonts/InkstickMono-Regular.ttf -o output/dispatch-source.svg
```

In `<style>` blocks, use `FontName` in a `class` or `object` selector for
names and rows. The `class` selector reaches qualifier captions too.
Nest `.Tracked` inside a role or diagram scope to match one stereotype.
When two equally specific CSS selectors both set the same property,
the first displayed stereotype supplies that property. A root font can
supply defaults for names and rows while stereotype captions retain
their own role. [PlantUML Style, Adding user defined style targets](https://plantuml.com/style-evolution)

```sh
node examples/registered-font-diagrams.mjs classifier-style > output/dispatch-styled.json
node dist/cli.js render output/dispatch-styled.json -o output/dispatch-styled.svg
```

### Style Association qualifiers

Set `sourceQualifierTextStyle` or `targetQualifierTextStyle` on an edge
that has a qualifier at that end. A reusable `qualifier` rule selects the
owning Classifier by ID or stereotype name. The edge's local end style
applies after the rule. Both typed qualifier keys and display captions
reserve their measured border box before the association is routed.
[OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/registered-font-diagrams.mjs qualifier > output/dispatch-route.json
node dist/cli.js render output/dispatch-route.json -o output/dispatch-route.svg
```

### Style a relationship caption

Set `style.text` on the edge for its central caption, end roles and
multiplicities. The name-reading symbol shares the caption's color.
An `edge` rule reuses typography by relationship kind, ID or diagram
family. The selected font determines the caption's measured clearance.
The association's endpoints, navigability and name-reading direction
remain defined by the relationship fields. The qualifier box uses its
own typography. [OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/registered-font-diagrams.mjs relationship > output/release-handoff.json
node dist/cli.js render output/release-handoff.json -o output/release-handoff.pdf
```

In compact graph source, `skinparam ArrowFontName` or `FontName` inside
a `skinparam arrow` block selects relationship captions. Use `arrow`
inside `<style>` for the same role, with an optional diagram scope.
State transitions also accept `stateArrowFontName`. Use the multiline
`skinparam component` and `skinparam usecase` blocks to scope
`ArrowFontName` to those drawing families. Standard defaults and
arrow font declarations apply in source order.
[PlantUML Skinparam, Font color, name and size and Examples](https://plantuml.com/skinparam)

```sh
node dist/cli.js render examples/registered-font-relationship.ink \
  --font Editorial=assets/fonts/InkstickMono-Regular.ttf -o output/release-source.svg
```

### Port captions

Use an inline `<font:Editorial>checked parcel</font>` span in a Creole
port label to select a captured face. A `port` rule can set caption size,
color or slant and scope them by diagram, port ID or the `port` kind.
The port's inline style can override those properties. When you omit the
label, the drawing uses the port ID. Use `label: ""` to hide the caption.
The caption reserves measured space outside the owner so that connectors
still attach to the boundary square.
[OMG UML 2.5.1 §11.3.4](https://www.omg.org/spec/UML/2.5.1/PDF)

```sh
node examples/registered-font-diagrams.mjs port > output/parcel-channels.json
node dist/cli.js render output/parcel-channels.json -o output/parcel-channels.pdf
```

### Export a captured font

PDF embeds selectable subsets and attaches `inkstick-registered-font-notices.txt`.
EPS paints the captured outlines. The `eps:text` format encodes the
same outlines as selectable Type 3 glyphs. EPS keeps font notices in
the UTF-8 comments alongside the physical page information.

TikZ and VDX use the captured glyph outlines. Image maps use the measured
caption bounds for linked text. An Excalidraw scene keeps the appearance
of a supplied face in an embedded PNG, with authored text, font data and
notices in the source sidecar when source metadata is enabled.

## Capture fonts from source authoring

Pass the registry to `parseText` as `{ fonts }`, or to a rendering method
as `{ preprocess: { fonts } }`. This also works when a source packet
contains several diagrams or expands an include. The original label text
and the captured bytes remain available in canonical JSON.

```sh
node examples/registered-font-diagrams.mjs inline > output/editorial-inline.json
node dist/cli.js render output/editorial-inline.json -o output/editorial-inline.svg
node dist/cli.js compile examples/registered-font-inline.ink > output/editorial-fallback.json
```

The final command records an `Editorial` alias to `diagram` and reports
where the source requests that family. The resulting JSON renders with
the same bundled fallback on every machine. An explicit reference in
canonical JSON needs either its captured face or a declared alias.

The CLI can capture the same source font from a local file.

```sh
node dist/cli.js render examples/registered-font-inline.ink \
  --font Editorial=assets/fonts/InkstickMono-Regular.ttf -o output/editorial-command.svg
```

Repeat `--font NAME=PATH` with the same family name to capture separate
weights or italic faces. The CLI reads the font metadata to choose their
descriptors. Canonical JSON already carries its own `fonts` registry.

For a local stdio MCP connection, pass the same dictionary as
`preprocess.fonts` to `inkstick_validate` or `inkstick_render`. The
example builds the request from the bundled face before starting the
server and writes the returned SVG.

```sh
node examples/registered-font-mcp.mjs > output/editorial-mcp.svg
```

## Choose fonts for document annotations

Set `FontName` in a CSS `title`, `header`, `footer`, `caption`, or `legend`
rule. The matching `skinparam` forms include `titleFontName Editorial`
and `skinparam title { ... }` with a `FontName` property on its own row.
`defaultFontName` and CSS `root` provide a shared document font. Later
ordinary declarations take precedence. Inline spans can select a face
within a single annotation.

```sh
node dist/cli.js render examples/registered-font-document.ink \
  --font Editorial=assets/fonts/InkstickMono-Regular.ttf -o output/editorial-document.pdf
```

[PlantUML Skinparam, Font color, name and size](https://plantuml.com/skinparam)

[PlantUML CSS style, Properties that can be styled](https://plantuml.com/style-evolution)

[OpenType 1.9.1 font file format](https://learn.microsoft.com/en-us/typography/opentype/spec/otff)

[OpenType 1.9.1 naming table and copyright records](https://learn.microsoft.com/en-us/typography/opentype/spec/name)
