# Discover compact source vocabulary

Use `inkstick keywords` or `inkstick --list-keywords` to see compact
source keywords, including preprocessing commands. `inkstick language`
lists the CSS property spellings, the accepted historical CSS spellings
with no effect, and the recognized legacy skin parameters. Add `--json`
to either command for structured output. `-language` and `--language`
also open the property vocabulary.

Use the SDK's `textCapabilities` or `inkstick_notations.text` in MCP
for the compact diagram families and runnable source samples.
[Compact source walkthrough](plantuml-text.md)

```sh
node dist/cli.js keywords --json
node dist/cli.js language --json
node examples/source-language.mjs
```

The SDK exposes the same dictionaries as `sourceKeywords` and
`sourceLanguage`. `textDiagramTypes` lists the compact diagram families.
The meaning of each property depends on its family, rendering role and
selector. Use the compiler's located diagnostics to check applicability
in a specific diagram.

The 478 legacy skin names come from the public PlantUML MIT 1.2026.8
CLI's `-language` report. The local generator reads only the factual
`skinparameter` section, normalizes spelling and sorts its names.

```sh
java -jar "$PLANTUML_JAR" -language > language-report.txt
node scripts/generate-skin-parameters.mjs language-report.txt
```

[PlantUML CLI documentation](https://plantuml.com/command-line) · [Pinned release](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8) · [Diagram coverage](coverage.md)
