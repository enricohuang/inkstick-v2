# Reuse values inside a style block

Define a custom property such as `--badge: #eaf2ff` before using
`var(--badge)` in a supported style property. Names are case-sensitive.
A definition is shared by selectors in that one `<style>` element.
A later definition applies to subsequent declarations. Each reference
expands once.

```sh
npm run examples -- source-style-variables
node dist/cli.js render examples/source-style-variables.ink --dark-mode -o output/inspection-dark.svg
```

An unresolved color chooses the native white fallback and emits a
located diagnostic. An unresolved thickness uses its numeric digits or
defaults to one. Use the same scoped styles with either drawing style.

[Runnable inspection example](../examples/source-style-variables.ink) ·
[PlantUML style syntax](https://plantuml.com/style-evolution)
