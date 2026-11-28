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

## Embedded artwork

Static SVG artwork keeps a local viewport and its own clip and paint IDs.
Filters inside a captured SVG image rasterize at that image's authored
width and height. The surrounding paths and captions remain vector content.

```sh
node examples/print-pdf-images.mjs > output/pickup-labels.pdf
```

The example repeats an SVG clip ID across two artwork resources. Each clip
applies to its own label. PNG and JPEG snapshots stay embedded images.
[SVG 2 §12.3](https://www.w3.org/TR/SVG2/embedded.html#ImageElement)

## Selectable captions and dash patterns

The PDF keeps authored lettering selectable. A decorative stroke behind
text uses the same embedded glyphs and an empty replacement-text marker.
The foreground remains searchable, and repeated authored captions keep
their own selection. Zero-length dash entries preserve dot spacing.

```sh
node examples/print-pdf-text.mjs > output/pickup-caption.pdf
```

[ISO 32000-1:2008 §§8.4.3.6 and 14.9.4](https://opensource.adobe.com/dc-acrobat-sdk-docs/standards/pdfstandards/pdf/PDF32000_2008.pdf)

## Diagram inputs and document selection

`renderPdf` makes a booklet from canonical input, a builder, compact text or
an ordered document set. Use `document`, `page` or `pages` to select views,
and `maxPages` to set the maximum output count. The views retain their
original physical sizes.

```sh
node examples/print-pdf-pages.mjs > output/pickup-booklet.pdf
node dist/cli.js render examples/sequence-page-breaks.ink --format pdf --page 2 -o output/receipt.pdf
```

CLI and `inkstick_render` use `pdf` for one file per exported view. A `.pdf`
path also selects the format. With multiple CLI outputs, supply an output
path or directory. MCP returns one `application/pdf` resource per view,
with dimensions in PDF points and its source document and page information.
