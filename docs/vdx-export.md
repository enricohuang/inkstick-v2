# Visio 2003 XML drawings

Export a measured diagram as a one-page Visio XML drawing with editable paths.
The same outline geometry works with both Inkstick rendering styles.

```sh
npm run build
node examples/visio-vector.mjs inkstick > receipt.vdx
node examples/visio-vector.mjs excalidraw > receipt-sketch.vdx
```

```js
import { render, svgToVdx } from '@inkstick/core';

const measured = await render('class Receipt', { renderer: 'excalidraw', metadata: true });
const { xml, width, height, units } = svgToVdx(measured.svg);
// Write xml to receipt.vdx. width and height are in Visio inches.
```

Bundled outlines keep the font appearance with the file. The caption is
also stored as shape data. Canonical data from a render requested with
`metadata: true` is retained in a passive compressed comment. The
document properties carry the bundled font notices. Print dimensions
derive from the measured SVG pixel size divided by its export DPI.
`svgVdxViewport(svg)` reports both the original pixels and the physical
drawing dimensions, with pages limited to 200 inches per side.

The [warehouse paint example](../examples/visio-paints.mjs) uses native
horizontal and vertical two-stop fills and draws a custom dashed pen at
its authored phase. Run `node examples/visio-paints.mjs > warehouse.vdx`
after building. Dashed strokes expand to editable path fragments. Cubic
fills retain their original curves, including when the same shape has a
dashed outline.

The [warehouse media example](../examples/visio-media.mjs) keeps the
background and foreground paths editable while placing group opacity in
one transparent PNG. Run `node examples/visio-media.mjs > traffic.vdx` to
see the reported media bounds on stderr. Complex paints, image resources,
nested text, legacy pen joins and crossing clips use the same approach.
`fallbacks` reports the media shape ID, reason, SVG pixel bounds and byte
count. `rasterScale` changes those embedded pixels only and defaults to
two. Select a value greater than zero and at most eight. A single PNG
is limited to 16 million pixels and 16,384 pixels per side.

The [linked caption example](../examples/visio-links.mjs) uses
`renderVdx(source, options)` from compact text to one whole drawing.
Try `node examples/visio-links.mjs > linked-ledger.vdx`. Specific caption
links sit above their encompassing links when both occur in the drawing.
Each address is a passive shape property. Tooltip-only regions stay in the
source. Activation depends on the drawing reader.
[Microsoft Visio 2003 SDK, Hyperlink row](https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/aa195695%28v%3Doffice.11%29) · [PlantUML Using Hyperlinks](https://plantuml.com/link)

Render one drawing per selected document or page from the CLI, SDK, or MCP.

```sh
inkstick render examples/visio-documents.ink --document handoff --page 2 --metadata -o handoff.vdx
node examples/visio-pages.mjs 2 > handoff.vdx
```

`iterateVdxDocuments(input, { document, page, metadata })` streams named
drawings through the ordinary document and page planner.
`renderVdxDocuments` collects up to 256 drawings by default.
Request `pages: 'whole'` for one drawing per document. Use
`format: 'vdx'` with `inkstick_render` for `.vdx` resources with
MIME type `application/vnd.visio`, physical inches, counts and fallback
records. Optional metadata carries the selected canonical model and its
document identity.

The drawing uses the Visio 2003 core schema, with cubic curves expressed as
NURBS geometry rows. Author and edit UML using Inkstick's canonical JSON.
[Microsoft Visio 2003 SDK, Geom element](https://learn.microsoft.com/en-us/previous-versions/office/developer/office-2003/aa197729%28v%3Doffice.11%29) · [Microsoft ShapeSheet NURBS function](https://learn.microsoft.com/en-us/office/client-developer/visio/nurbs-function)
