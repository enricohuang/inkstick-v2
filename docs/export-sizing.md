# Export sizing

Add `exportOptions.scale` and `exportOptions.dpi` to canonical JSON or
builder options. A scale is a positive number or an object with a fit
width or height and an optional `maxFactor`. The whole scene uses one
uniform factor. The SDK exposes logical and physical dimensions in the
`export` result, and the PNG raster scale applies afterward.

The compact reader accepts decimal and fractional zoom, width and height
fits, and `max` fits that avoid zoom enlargement. A global
`skinparam dpi 144` sets output density. The default is 96.
[PlantUML Common commands, Zoom or Scale](https://plantuml.com/commons)

```sh
node dist/cli.js compile examples/export-sizing.ink
npm run examples -- export-sizing
```

Both renderers measure the original scene with their bundled font.
Physical sizing changes the SVG viewport and preserves measured paths,
labels and seed behavior. DPI applies after the zoom or fit. A PNG with
explicit DPI carries a `pHYs` chunk in pixels per metre. The raster scale
multiplies both the pixel dimensions and the stored DPI so that physical
print dimensions stay the same for a given authored view.

```sh
node dist/cli.js render examples/export-sizing.ink --format png --scale 2 -o output/parcel-print.png
```

[PNG Third Edition §11.3.4.3](https://www.w3.org/TR/png-3/#11pHYs)

## Physical page grids

Use `exportOptions.pages` with positive integer `columns` and `rows`.
Optional margins and colors style the physical page boundary. A declared
border reserves one physical pixel. Cells are emitted down each column
before moving to the next column.

```sh
node examples/page-grid.mjs 3 > page-3.svg
node examples/page-grid.mjs 4 --png > page-4.png
```

Use `renderPage` for one page, `renderPages` for a bounded result, or
`iteratePages` to stream. Grid cropping reuses the measured whole scene.
Each result's `page` describes the physical tile and `sourceExport`
describes the original export sizing when supplied.
[PlantUML Class guide, Splitting large files](https://plantuml.com/class-diagram) · [CSS Color 4 §6.1](https://www.w3.org/TR/css-color-4/#named-colors)

Compact structural text accepts `page 2x2` and the diagram-scope
settings `pageMargin`, `pageExternalColor` and `pageBorderColor` through
`skinparam`. Collection export numbers a source group's tiles before
moving to its next independent structural sheet. Select that flat output
with `page`. Each result also carries its tile's local number.

```sh
node dist/cli.js render examples/grid-pages.ink --format png --pages all --output-dir output/dispatch
```

PNG export uses the declared grid automatically. SVG defaults to the
whole scene. Pass `--pages all` to write SVG tiles or `--pages whole`
to keep a PNG whole. Pass `--page NUMBER` for one tile. MCP
`inkstick_render` uses the corresponding `pages` and `page` arguments
and returns the physical viewport with each selected tile.

## Sequence page breaks

In Sequence text, `newpage Follow-up` records a logical page break with
an optional following-page title. The builder offers `pageBreak(title)`.
These controls stay inside one canonical interaction with the same
lifelines, messages and execution spans. `ignore newpage` suppresses
later break directives in the text. The whole-scene layout reports
the measured boundary positions.
[PlantUML Sequence guide, With newpage](https://plantuml.com/sequence-diagram)

```sh
node dist/cli.js compile examples/sequence-page-breaks.ink
```

Use `renderPage` or `iteratePages` to draw a Sequence page from
the same measured interaction. Lifeline axes and continuing executions
retain their identity across the boundary. A page-specific title appears
above its selected interaction window. Physical tiles apply after the
logical Sequence page is laid out.

```sh
node examples/sequence-page.mjs 1 > pickup-first.svg
node examples/sequence-page.mjs 2 --png > pickup-next.png
```

CLI and MCP export separate SVG or PNG artifacts for Sequence `newpage`
views. Select a flat output with `--page` or keep the whole interaction
with `--pages whole`. Named sources remain one canonical Sequence
document. XMI retains one semantic artifact for that complete interaction.

```sh
node dist/cli.js render examples/sequence-page-collection.ink --format svg --output-dir output/pickup
node dist/cli.js render examples/sequence-page-collection.ink --document interaction --page 2 -o output/pickup-next.svg
```

In Sequence page views, `%page%` and `%lastpage%` expand in the title,
inline header and inline footer. A template also works for a single
page. The whole document and canonical JSON retain the editable strings.
The optional `left`, `center` or `right` prefix aligns a margin caption.
[PlantUML Sequence guide, %page% and %lastpage% variables](https://plantuml.com/sequence-diagram) · [PlantUML Common commands, Footer and header](https://plantuml.com/commons)

```sh
node dist/cli.js render examples/sequence-page-templates.ink --page 2 --format svg -o output/sequence-page-two.svg
```

## Choose output controls

Use the [document export guide](document-exports.md) for runnable SVG,
PDF, and HTML examples and the corresponding discovery settings.
