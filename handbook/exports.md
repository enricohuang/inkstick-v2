# Rendering and exports

Use the same model across both drawing styles. Changing the renderer changes
strokes and typography. A theme changes the base appearance, and a seed
reproduces the sketch strokes.

```sh
node dist/cli.js render examples/class.ink --renderer inkstick -o output/class.svg
node dist/cli.js render examples/class.ink --renderer excalidraw --theme clean --seed 23 -o output/class-clean.svg
node dist/cli.js render examples/sequence-parcel-pickup.ink --renderer excalidraw --scale 2 -o output/pickup.png
```

The SDK accepts the drawing style as the `renderer` option of `renderSvg`
and `renderPng`. The CLI selects the export from the output extension or
an explicit `--format` argument.

## Choose an output

| Output | Use |
| --- | --- |
| SVG | Vector diagrams for browsers and documentation. Set accessible titles and descriptions with SVG export options. |
| PNG | Raster previews and documents that require pixels. Increase resolution with `--scale`. |
| PDF, EPS, LaTeX | Print or document workflows with measured vector paths. |
| Excalidraw, VDX | Editable drawing exports. Excalidraw keeps supported geometry and text editable and flattens some visual effects. |
| HTML | Offline Class catalogs with links and an optional overview. |
| SCXML | A supported State diagram or event-only statechart export. |
| XMI | Supported drawing dialects and a separate native UML resource interchange path. |
| Terminal text | ASCII or Unicode previews for terminals. |

[Document export options](https://github.com/enricohuang/inkstick-v2/blob/main/docs/document-exports.md)
· [SVG accessibility](https://github.com/enricohuang/inkstick-v2/blob/main/docs/svg-accessibility.md)
· [Export sizing and paging](https://github.com/enricohuang/inkstick-v2/blob/main/docs/export-sizing.md)

## Keep recoverable source

Use `--metadata` when you want an exported SVG, PNG, or Excalidraw file to carry
recoverable authoring data. Use `--no-metadata` when you want a plain image for
sharing. To recover the canonical model from an embedded snapshot, use
`extract --model`.

```sh
node dist/cli.js render examples/sequence-parcel-pickup.ink --metadata -o output/pickup.svg
node dist/cli.js extract output/pickup.svg --model -o output/pickup.recovered.json
```

An editable scene preserves the author's model as a snapshot. Changes to the
drawing in Excalidraw leave the snapshot as authored.
[Source metadata](https://github.com/enricohuang/inkstick-v2/blob/main/docs/source-metadata.md)
· [Editable Excalidraw scenes](https://github.com/enricohuang/inkstick-v2/blob/main/docs/excalidraw-scenes.md)
