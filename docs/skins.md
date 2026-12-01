# Select a named source skin

Write `skin studio` to load the complete `studio.skin` stylesheet.
Names are case-sensitive. A named file contains raw CSS and supplies
root defaults for `FontName`, `FontSize`, `FontStyle`, `FontColor`,
`LineColor`, `BackgroundColor`, `LineThickness`, and
`HorizontalAlignment`.

```sh
node dist/cli.js render examples/source-styles/intake.ink -o output/intake.svg
npm run examples -- source-custom-skin
```

The last name before styling starts supplies the defaults. A diagram
element, `skinparam`, `<style>`, a stylesheet reference or a header
starts styling. Titles, footers, captions and legends can appear before
the skin. A later name is loaded and checked, with a warning at its
declaration.

Local CLI inputs can pick up an adjacent `plantuml.skin` when there is
no early explicit name. In the SDK pass `implicitSkin: true` with
your resource resolver or catalog. In MCP supply
`preprocess.implicitSkin: true` and the stylesheet in
`preprocess.modules`. Standard input can name its skin explicitly.

Use a [stylesheet fragment](source-style-files.md) for partial rules
and [style variables](source-style-variables.md) for shared values.
Both drawing styles consume the resulting version-1 style rules.

[Intake example](../examples/source-styles/intake.ink) ·
[Studio stylesheet](../examples/source-styles/studio.skin) ·
[PlantUML Style Evolution](https://plantuml.com/style-evolution)
