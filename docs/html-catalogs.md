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
