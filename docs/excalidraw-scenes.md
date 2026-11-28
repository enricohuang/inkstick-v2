# Editable Excalidraw scenes

An Excalidraw v2 file lets you move a group, edit an ordinary label, and
adjust a line in the editor. Inkstick exports the measured scene in physical
pixels and preserves the authored UML in a locked metadata carrier. Edits in
the editor leave that snapshot intact.

```sh
mkdir -p output
node examples/editable-scene.mjs > output/dispatch.excalidraw
```

Open the file in Excalidraw and try moving the Clerk group or editing its
label. The title gradient remains an embedded PNG, and the relationship
paths remain native objects. [Runnable SDK example](../examples/editable-scene.mjs)

`svgToExcalidraw(svg, { rasterScale: 2 })` accepts a complete static SVG
and returns `scene`, `json`, `sidecar`, `width`, and `height`. Render with
`{ renderer: 'excalidraw', metadata: true }` to use Excalifont and retain
recoverable authoring data. Pass the resulting scene JSON to
`extractDiagramMetadata` or `extractSource` to read that data.

The exporter keeps solid rectangles, ellipses, outlines, and plain
Excalifont text editable. It subdivides curved strokes using measured
coordinates and groups primitives by their diagram owner. Gradients,
patterns, unsupported fonts, and clipped or composited artwork become
local media where needed. Each image in `sidecar.fallbacks` records its
owner and the reason for keeping it as an appearance asset.

## Export and recover source

The CLI selects the scene format from the `.excalidraw` extension.
Select `--no-metadata` to omit the source and canonical model.

```sh
node dist/cli.js render examples/class.ink -o output/class.excalidraw
node dist/cli.js extract output/class.excalidraw --model
node dist/cli.js render examples/visio-documents.ink --format excalidraw --pages all --output-dir output/scenes
```

`renderExcalidraw(input)` defaults to Excalifont rendering with metadata.
`iterateExcalidrawDocuments(input, options)` streams named files and accepts
`document`, `page`, and `pages`. Logical Sequence breaks create separate
files by default. A physical tile grid remains whole until you ask for
`pages: 'all'` or a numbered page.

Call `inkstick_render` with `format: 'excalidraw'` to receive a scene
resource and counts of editable labels and appearance assets. Decode
the resource blob as UTF-8 JSON. Supply that text as `image` to
`inkstick_extract` with `format: 'excalidraw'` to recover the snapshot.

Scene dimensions are bounded to 1,000,000 pixels per side, with limits of
100,000 elements, 2,000,000 geometry points, and 128 million output bytes.
An individual media island is limited to 16 million pixels and 16,384 pixels
per side. Choose a smaller raster scale for large appearance assets. SVG
input uses local resources, including embedded images.

The exporter follows Excalidraw's public v2 file format and the pinned
MIT element types. The Excalidraw renderer separately adapts upstream
drawing and font metrics. [Excalidraw file format](https://plus.excalidraw.com/docs/sdk/codebase/json-schema) ·
[Scene provenance](../third_party/excalidraw/scene-provenance.json) ·
[Licenses and drawing attribution](../THIRD_PARTY_NOTICES.md#excalidraw-drawing-and-excalifont)
