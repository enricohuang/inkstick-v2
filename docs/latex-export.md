# LaTeX and TikZ drawings

The [runnable Class example](../examples/print-tex.mjs) exports measured
paths and bundled font outlines. Compile the result with LaTeX and TikZ.
Exporting from Inkstick requires no local TeX installation.

```sh
npm run build
node examples/print-tex.mjs > receipt.tex
pdflatex -no-shell-escape receipt.tex
node examples/print-tex.mjs --excalidraw --picture > receipt-picture.tex
pdflatex -no-shell-escape examples/print-tex-host.tex
```

```js
import { render, svgToLatex } from '@inkstick/core';

const measured = await render('class Receipt', { renderer: 'excalidraw', metadata: true });
const { tex, width, height } = svgToLatex(measured.svg, { preamble: false });
```

The default document uses the `standalone` class. A picture with
`preamble: false` can be included with `\input` in a host document that
loads `tikz`, `graphicx` and `hyperref`. The [host example](../examples/print-tex-host.tex)
ends its input line with `%` to keep the picture flush with its physical bounds. Physical dimensions are big
points (`bp`, 1/72 inch). The picture clips to those dimensions.
Bundled glyphs preserve the selected style without host fonts. Its
comments carry full font notices and opt-in canonical source metadata.

The [clipped artwork example](../examples/print-tex-clips.mjs) preserves
even-odd clip paths and nested viewports. It also shows a nonuniformly
scaled pen. Run `node examples/print-tex-clips.mjs > loading-lane.tex`
and compile it like the Class example. The pen transforms with its path,
including its caps, dash phase, and joins.
[PGF/TikZ Manual, §108.4 Canvas Transformations](https://tikz.dev/base-transformations#sec-108.4)

The [transparent artwork example](../examples/print-tex-media.mjs)
generates a TeX file and its PNG asset. Compile from the generated
directory so TeX can resolve the relative asset paths.

```sh
node examples/print-tex-media.mjs output/tex-media
(cd output/tex-media && pdflatex -no-shell-escape traffic.tex)
```

Gradients, patterns, embedded artwork and effects can use bounded PNG
assets. The SDK returns each file in `assets` and each placement in
`fallbacks` with its reason and SVG pixel bounds. Write the returned
asset paths next to the TeX output. Filenames use the SHA-256 digest of
the image bytes. Use `assetPrefix` for a relative directory from the
TeX compilation root and `rasterScale` to select the image density.
The density defaults to two and must be positive and at most eight.
[PGF/TikZ Manual, §110 Declaring and Using Images](https://tikz.dev/base-images) · [LaTeX graphicx package](https://ctan.org/pkg/graphicx)

Use `renderLatex(source, options)` to render one whole drawing directly.
The [linked Sequence example](../examples/print-tex-links.mjs) writes an
embeddable picture with a web link and a named PDF destination.

```sh
node examples/print-tex-links.mjs > handoff-picture.tex
pdflatex -no-shell-escape examples/print-tex-links-host.tex
```

Author the named link with `latex://handoff-result` and define the
matching destination in the [host document](../examples/print-tex-links-host.tex)
using `\hypertarget`. Link regions use measured geometry and stay within
the current clip and physical viewport. The record stays independent of
UML identity.
[PlantUML Creating Links in LaTeX](https://plantuml.com/latex) · [Hyperref manual, §§4.3 and 7.7](https://tug.ctan.org/macros/latex/contrib/hyperref/doc/hyperref-doc.html)

The supported output modes follow the public PlantUML LaTeX syntax reference.
Geometry follows the standard PGF path and paint interfaces.
[PlantUML LaTeX support](https://plantuml.com/latex) · [PGF/TikZ Manual, §§102 and 104](https://tikz.dev/base-paths)
