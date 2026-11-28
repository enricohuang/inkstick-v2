# PDF export from measured SVG

Create a PDF with one Class view in each rendering style.

```sh
mkdir -p output
node examples/print-pdf.mjs > output/parcel.pdf
```

```js
import { render, svgToPdf, svgsToPdf } from '@inkstick/core';

const drawing = await render(source);
const print = await svgToPdf(drawing.svg);
const booklet = await svgsToPdf([firstPage.svg, secondPage.svg]);
```

Each viewport keeps its physical size. `svgPdfViewport(svg)` returns
width and height in PDF points. The default density is 96 pixels per inch.
An explicit DPI applies before the 72-points-per-inch conversion. The page
limit is 14,400 points per side. `svgsToPdf` accepts an iterable or async
iterable and defaults to at most 256 pages.

Supported SVG drawing features include opaque paths, gradients, clips,
embedded PNG and JPEG, and text measured with the bundled fonts. Hyperlink
rectangles lie within the visible PDF page. Diagram output with
`metadata: true` carries its canonical JSON and source as a passive
attachment. The bundled font licenses accompany every PDF.

[PDFKit page setup](https://pdfkit.org/docs/getting_started.html) · [PDFKit embedded files](https://pdfkit.org/docs/attachments.html) · [SVG-to-PDFKit](https://github.com/alafr/SVG-to-PDFKit)
