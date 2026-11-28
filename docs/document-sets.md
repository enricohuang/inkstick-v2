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
