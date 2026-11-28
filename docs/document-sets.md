# Document sets

A version 1 document set groups ordered diagrams. Each entry has a stable
document ID and its own diagram, whose element identifiers are local.
Use the SDK builder and parser to combine different diagram families.

```sh
node examples/parcel-document-set.mjs > parcel-pickup.json
```

Use `documentSet({ name })` to start a builder and
`.document(id, diagram, options)` for each entry. The
[document set schema](../schema/document-set-v1.json) describes the JSON
envelope. `parseDocumentSet` validates the individual diagrams and
requires unique document IDs. `validateDocumentSet` returns diagnostics
with the entry index, such as `documents.1.diagram.edges.0.to`.

An entry can carry `sourceId`, `outputName` and a `sourcePage` record.
A logical source page group is complete, contiguous and numbered in source
order. All its entries carry the same source ID and output name.

## Compact text envelopes

```sh
node examples/parcel-document-set.mjs --text > parcel-pickup.json
```

Give each diagram its own `@startuml` and `@enduml` lines. An optional
`(id=NAME)` after the opening keyword sets its source ID. Text after the
opening directive can name the output. Quoted filenames and wrappers
embedded in line comments are accepted. The compiler records each
diagram's physical lines and columns in the source map.

See the public PlantUML guide sections *How and where diagrams can be
written*, *File naming* and *Include with identifier* for these spellings.
[Embedded diagrams into source code](https://plantuml.com/sources)

## Select and name artifacts

```sh
node examples/parcel-document-exports.mjs
node examples/parcel-document-exports.mjs --svg > parcel-types.svg
node examples/parcel-document-exports.mjs --scxml > locker-lifecycle.scxml
```

Use `planDocumentExports` to obtain output names and document metadata
before rendering. The `document` option selects a one-based input
ordinal, a canonical document ID or an unambiguous source ID. A source ID
can select all pages of one logical group. The `page` option selects a
one-based artifact within that selection.

Output names come from explicit wrapper names or the configured base
name. Choose `collisions: 'number'` to number repeated names, `'error'`
to refuse collisions, or `'overwrite'` to reuse them. Stream images with
`iterateDocumentExports` or collect a bounded array with `renderDocuments`.
Use `iterateScxmlDocuments` or `exportScxmlDocuments` for State XML.

## CLI selection

```sh
node dist/cli.js schema --document-set
node dist/cli.js compile examples/parcel-document-set.puml -o parcels.json
node dist/cli.js render examples/parcel-document-set.puml --output-dir parcel-images
node dist/cli.js render examples/parcel-document-set.puml --document events --scxml-profile statechart -o locker-events.scxml
```

The CLI recognizes a canonical set or named text envelopes. Use
`--document-set` to promote a single diagram when compiling or validating.
Select an artifact with `--document` or `--page`. For several artifacts,
use `--output-dir` or provide an output basename with `-o`.

## MCP selection

The stdio tool `inkstick_schema` accepts `kind: "document-set"`.
`inkstick_validate` checks collection inputs and preserves scoped
diagnostics. Call `inkstick_render` with a set or named text, a format, and
optional `document`, `page`, `pages` and `collisions` controls.

An output includes its `sourceDocument` and `artifact`. SVG and SCXML
arrive as resources, while PNG arrives as an image. A request yields up
to 64 artifacts with a total raster limit of 64 million pixels.

## Diagrams embedded in source files

Use `@pause` to skip host source, `@append` to add one UML line from a
comment while paused, and `@unpause` to resume the regular diagram.
Diagnostics report the original host file, line and column. The example
runs as plain text input to the Inkstick CLI.
[PlantUML source guide](https://plantuml.com/sources)

```sh
node dist/cli.js compile examples/embedded-source.c
```

## Independent structural pages

A bare `newpage` opens another structural drawing in the same source
envelope. Each drawing owns its elements, relationships and title.
The first page's exact UML edition is inherited when a later page omits
its own selector. Add `title TEXT` on the new sheet to label it.
Class member rows preserve literal `newpage` text.
[PlantUML Use Case guide, Splitting diagrams](https://plantuml.com/use-case-diagram)

```sh
node dist/cli.js compile examples/structural-pages.ink
node dist/cli.js render examples/structural-pages.ink --document receipt --format png --output-dir output/review
```

The two drawings have a common source ID and separate canonical document
IDs. `--document receipt` selects the source group. Use `--page 2` or
the second canonical ID for a single sheet.
