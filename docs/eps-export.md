# Encapsulated PostScript export

Convert a measured SVG from either renderer to a single EPS page. Captions
use outlines from the same bundled fonts used for SVG layout. The export
also carries their notices and retains the authored print density.

```sh
mkdir -p output
node examples/print-eps.mjs > output/parcel.eps
node examples/print-eps.mjs excalidraw selectable > output/parcel-sketch.eps
```

```js
import { render, svgEpsViewport, svgToEps } from '@inkstick/core';

const image = await render(source);
const viewport = svgEpsViewport(image.svg);
const eps = svgToEps(image.svg);
```

`viewport.width` and `viewport.height` are points. Inkstick uses 72 points
per inch and a default density of 96 pixels per inch. An authored DPI applies
to the measured physical viewport. EPS pages have an upper bound of 14,400
points per side. To write a specific diagram page, convert the SVG returned
by `renderPage`.

The encoder supports static opaque shapes, clip paths and measured text.
It uses EPSF 3.0 page bounds and restores the including page's graphics
state. [Adobe EPSF 3.0, Tech Note 5002, §2](https://printtechnologies.org/standards/files/epsf_spec_v3_0.pdf)

Use `{ text: "selectable" }` as the second argument to retain a text layer
in converters that support PostScript Type 3 fonts. Glyphs are embedded as
bounded subsets of the same bundled outlines. The default `"outlines"` mode
writes paths for every visible glyph. [PostScript Language Reference, 3rd ed., §5.7](https://www.adobe.com/jp/print/postscript/pdfs/PLRM.pdf)

Transparent fills, filters, complex clips and raster images use local
pixel regions composited over opaque white. Simple embedded SVG keeps
its own vector paths, viewport and resource IDs. Opaque marks outside those
regions stay in the vector program. Set `rasterScale` greater than zero and at most eight
to control those regions' raster resolution.
The default is 2.

```sh
node examples/print-eps-composite.mjs > output/parcel-composite.eps
```
