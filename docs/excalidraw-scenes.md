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
