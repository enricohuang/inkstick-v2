# Obfuscate a diagram

`obfuscateDiagram` takes text or diagram JSON and returns a canonical model
with deterministic aliases. Identifiers, references, visible labels and
style selectors use the same mapping. UML families, relationship directions,
typed fields, numeric values, and multiplicities keep their meaning.

Use `obfuscateDocumentSet` for a collection, or `obfuscate` to select either
form automatically. Each input uses one mapping. Both methods accept the
ordinary bounded options for compiling source.

Embedded images, fonts, sprites, child drawings and width tables are removed.
Font names use bundled face references and link destinations use
`example.invalid`. The result carries fresh authoring metadata. Machine data
such as time zones, units and numeric values remains visible. Review those
fields when choosing what to share.

```sh
node examples/obfuscate-canonical.mjs > anonymous.json
node examples/obfuscate-canonical.mjs --svg > anonymous.svg
```

[Runnable SDK example](../examples/obfuscate-canonical.mjs)

## Write an obfuscated model from the CLI

```sh
node dist/cli.js obfuscate examples/anonymous-dispatch.ink -o anonymous.json
node dist/cli.js render anonymous.json --renderer excalidraw --metadata -o anonymous.svg
```

`render --obfuscate` and `render --format obfuscate` also write canonical
JSON. Source options apply before conversion. When validation fails, the
diagnostics keep the original file and line.

[Runnable source example](../examples/anonymous-dispatch.ink) · [PlantUML Command line](https://plantuml.com/command-line)
