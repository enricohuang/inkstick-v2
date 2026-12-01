# Braille PNG presentation

Run the example from a built checkout to produce `output/braille-png.png`.

```sh
npm run build
node examples/braille-png.mjs
```

The example uses normal compact Sequence source. Open
`examples/braille-parcel.ink` and change `check label 2` to `check label 3`.
Run the example again to see the different digit cell.

```js
import { renderPng } from '@inkstick/core';

const png = await renderPng('Clerk -> Desk: check label 2', {
  pngPresentation: 'braille',
  metadata: true,
});
```

Use `render` with the same option to inspect the dot SVG that backs the
PNG. `renderPage` selects a logical Sequence page or PNG tile. The usual
PNG scale and DPI options also apply. The dot presentation always uses
fixed cell metrics and reports the `inkstick` renderer. Graph relationships
and Sequence messages keep their measured contacts and semantic arrowheads.

In a local installation, either CLI spelling produces a PNG file.

```sh
inkstick render examples/braille-parcel.ink --format braille -o parcel.png
inkstick render examples/braille-parcel.ink --format png --braille --skip-fresh -o parcel.png
```

For MCP use `inkstick_render` with `format: "png"` and `braille: true`.
Set `braille: true` on `inkstick_check_freshness` for a receipt produced
by `--skip-fresh` with the dot presentation. Ordinary PNG and Braille PNG
carry distinct render settings even when they share the same source.

The six-dot Latin alphabet is uncased. Digits `0` through `9` use the
patterns for `j` through `i`, and common punctuation has individual cells.
Pre-encoded Unicode Braille patterns retain all eight dot positions. An
unsupported UTF-16 unit displays a full six-dot cell. The output is a
diagram caption projection. For literary Braille, use the appropriate
language transcription system. Optional PNG metadata retains the original
caption, source, and canonical model.

Rich artwork uses readable terminal placeholders. The finished image has
black dots on white, and the metadata can retain inline link addresses.
A single export is bounded to 250,000 dots. Split larger diagrams into
pages or smaller documents.

The caption and geometry fixtures were authored independently and checked
against PlantUML MIT 1.2026.8. Unicode 16.0 §21.1.1 defines dot positions.
[Unicode Braille Patterns](https://www.unicode.org/versions/Unicode16.0.0/core-spec/chapter-21/) · [International Council on English Braille](https://iceb.org/publications/ueb/) · [PlantUML command line](https://plantuml.com/command-line)
