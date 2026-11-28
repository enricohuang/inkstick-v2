# Inspect a source definition receipt

Use an `@startdef(id=NAME)` envelope to declare a source definition.
Its receipt displays the authored header as a title-only Sequence view.
The body runs through preprocessing, so its logs and source diagnostics
retain their physical locations. The expanded body remains source data.

```sh
npm run build
node dist/cli.js compile examples/source-definition-receipt.ink
node dist/cli.js render examples/source-definition-receipt.ink \
  --document REVIEW --metadata -o output/definition-receipt.svg
```

The example creates an independently named receipt and a normal Sequence
document. Each envelope has its own variables and callables. The
`REVIEW` receipt logs `Prepared` and keeps its authored header in the
rendered title. With metadata enabled, the SVG carries the original file
source and the receipt's title-only model.

The SDK returns completed body rows with a preprocessing failure when they
are available. These rows help diagnose the source and keep the original
include locations. Body SVG and handwritten options yield a warning.
Set those options on the diagram that displays the body or use canonical
export options for the receipt.

[PlantUML Sources, Include with definition identifier](https://plantuml.com/sources)

## Import a definition supplied by the SDK

The low-level `definitions` option accepts `SourceDefinition` records with
an ID, body rows and optional source context. Use `!includedef NAME` to
import the selected body. IDs match case-insensitively. The import executes
with the values and callables visible at the call site. Variable changes
and callable declarations in the imported body stay in that import.

```sh
node examples/source-definition-sdk.mjs
```

The example binds a prepared source placeholder in its caller and retains
the body's physical file and row names. Repeated imports share the
caller's instruction, input, output, variable data and depth bounds.
Imported archive search capabilities remain available in the source
session. An unknown definition produces a located warning and emits no rows.

[PlantUML Sources, Include with definition identifier](https://plantuml.com/sources)
