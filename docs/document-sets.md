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
