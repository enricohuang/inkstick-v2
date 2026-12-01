# Load a stylesheet from a file

Write `<style file="review.css">` on its own line. The stylesheet
fragment supplies the properties you want to change. It participates in
the same source order as inline style blocks. If a rule is malformed,
the diagnostic points to the stylesheet's physical file and line.

```sh
node dist/cli.js render examples/source-styles/handoff.ink -o output/handoff.svg
npm run examples -- source-external-styles
```

The local CLI resolves relative resources beside the referring file.
In the SDK use `compileText(source, { include })` or
`compileTextAsync(source, { include })` with a resolver. Source catalogs
and imported libraries can supply stylesheets through their existing
capabilities. MCP accepts in-memory resources using `preprocess.modules`.

Stylesheets contain passive CSS. Use inline properties or custom CSS
variables for values. Executable source commands and diagram wrappers
produce a diagnostic.

[Handoff source](../examples/source-styles/handoff.ink) ·
[Review stylesheet](../examples/source-styles/review.css) ·
[PlantUML Style Evolution](https://plantuml.com/style-evolution)
