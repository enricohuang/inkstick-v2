# Draw an intentional empty interaction

An empty UML envelope with adjacent markers produces an intentional empty
Sequence view. Whole-line comments or preprocessing commands can appear
between the markers when preprocessing consumes them.

```sh
npm run build
node dist/cli.js render examples/source-empty-interaction.ink \
  --document READY --metadata -o output/empty-interaction.svg
```

The example emits a preprocessing log and opens an empty canvas. A retained
blank or whitespace-only row inside an otherwise empty envelope produces a
located syntax error. Remove those rows or add diagram content. The opening
marker supplies the empty view's source location.

Use the same intent in version-1 JSON by setting `emptyView: true` with
empty `participants` and `events` arrays. In JavaScript, use
`diagram('sequence', { emptyView: true }).build()`. Omit the flag when adding
interaction content. Ordinary annotations such as a title still form a
valid document-only view through the existing annotation rules.

[PlantUML Sources, wrapper syntax](https://plantuml.com/sources)

## Apply presentation to an empty canvas

```sh
node dist/cli.js render examples/source-empty-presentation.ink \
  --document CANVAS --metadata -o output/empty-presentation.svg
```

A closed envelope with supported page styles or output sizing can also
produce an empty Sequence view. The example sets the page paint and bounds
its output width. Blank lines around a valid presentation command are
allowed. The first presentation command supplies the source location.
Malformed styles and output sizes retain their diagnostics.

[PlantUML Common commands, Zoom or Scale](https://plantuml.com/commons)
[PlantUML Skinparam, Changing colors](https://plantuml.com/skinparam)
