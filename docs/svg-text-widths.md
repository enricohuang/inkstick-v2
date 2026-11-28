# Reserve a width for a character or sequence

Use `exportOptions.svg.textWidths` in JSON or JavaScript builder
options. Each entry maps a displayed string to a literal sample
measured in the text's active font. The longest available target
matches first. The sample is measured once, with its ordinary width.

```sh
npm run build
node dist/cli.js render examples/svg-text-widths.json -o output/inspection-widths.svg
node dist/cli.js render examples/svg-text-widths.json -o output/inspection-widths.png
```

Here the `M` uses the width of `I`, and `Ω` uses the width of `XX`.
The SVG text retains `M` and `Ω`. The measured cells feed wrapping,
table columns, and visual layout. An empty sample reserves zero width.
Each table admits up to 512 single-line targets, with a limit of 512
UTF-16 code units in each target or sample.

PlantUML-compatible source uses `!pragma svgSize <U+03A9> XX`
or a literal target such as `!pragma svgSize M I`. Each declaration
adds or replaces one target. Use ordinary spaces between the target
and sample. The first sample word supplies the width, with quotes read
as literal characters. The source guide covers the uppercase `<U+HEX>`
form for a single Unicode character.

```sh
node dist/cli.js render examples/svg-text-widths.ink -o output/inspection-source.svg
```

[PlantUML SVG, svgSize Pragma](https://plantuml.com/svg)
[W3C CSS Transforms Level 1, SVG transform functions](https://www.w3.org/TR/css-transforms-1/#svg-transform-functions)
