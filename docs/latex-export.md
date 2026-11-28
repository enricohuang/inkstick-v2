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

The supported output modes follow the public PlantUML LaTeX syntax reference.
Geometry follows the standard PGF path and paint interfaces.
[PlantUML LaTeX support](https://plantuml.com/latex) · [PGF/TikZ Manual, §§102 and 104](https://tikz.dev/base-paths)
