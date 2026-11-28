# Offline Class catalogs

A Class catalog contains an index, a page for each classifier, shared
styles with bundled fonts, and a `NOTICE.txt` file. The overview uses
the same measured SVG as the diagram renderer.

```sh
npm run build
node examples/class-catalog.mjs output/dispatch-catalog
```

Open `output/dispatch-catalog/index.html`. Choose **Supply.Dispatch**
to see its field and operation, then follow the realization link to
**Tracking**. Keep the index, classifier pages, stylesheet, and notices
together when moving the catalog. [Source example](../examples/class-catalog.ink)

```js
import { exportHtml } from '@inkstick/core';

const catalog = await exportHtml('class Dispatch\ninterface Tracking\nDispatch ..|> Tracking', {
  renderer: 'excalidraw',
  metadata: true,
});
console.log(catalog.files.map(file => file.fileName));
```

`exportHtml` accepts compact Class text, canonical JSON, or a graph builder.
It returns the canonical model, diagnostics, classifier and relationship
counts, and UTF-8 files with their MIME types. Set `overview: false` for
a text-only classifier index. `maxBytes` can lower the 128 million byte
budget. A catalog contains up to 5,000 files.

## CLI and document sets

```sh
node dist/cli.js render examples/class-catalog.ink -o output/catalog.html --metadata
node dist/cli.js render examples/class-catalog-packet.ink --format html --output-dir output/catalogs --html-no-overview
```

The first command creates `output/catalog/index.html` and its sibling files.
The second creates the named `guides/dispatch` and `guides/dispatch_001`
catalogs under `output/catalogs`. `--document` selects a source document
by ID or ordinal. `--page` selects a catalog by its flat ordinal. Visual
grids stay within their Class catalog. [Named source packet](../examples/class-catalog-packet.ink)

`iterateHtmlDocuments` streams named catalogs after checking the selected
families and requested collisions. `exportHtmlDocuments` collects them with
defaults of 256 catalogs and 128 million total UTF-8 bytes. Override those
limits with `maxExports` and `maxTotalBytes`.

Call MCP `inkstick_render` with `format: 'html'` and set
`htmlOverview: false` to omit the diagram. Each file is a text resource
with its MIME type. The output manifest preserves the relative paths
for the index, classifier pages, styles and notices.

## Classifier pages

Filenames use canonical IDs, so classes with identical display names have
distinct addresses. Pages show qualified names, package breadcrumbs,
fields and operations, template parameters, constraints, and relationships
with their authored endpoints and Association end data. The overview
and pages share the same model across both renderer choices.

`metadata: true` embeds a passive source record in each HTML page. Read
`document.querySelector('#inkstick-source').content.textContent` and parse
the JSON to recover the canonical model and available text. The record
uses the HTML template element. [HTML Standard §4.12.3](https://html.spec.whatwg.org/multipage/scripting.html#the-template-element)

PlantUML documents an experimental HTML format and the compact Class
syntax. Inkstick catalog pages use validated canonical Class identities.
[PlantUML command-line formats](https://plantuml.com/command-line) ·
[PlantUML Class syntax](https://plantuml.com/class-diagram)
