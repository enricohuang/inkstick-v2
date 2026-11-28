# Recovering source from images

An SVG, PNG, or Excalidraw scene can carry authoring text and the canonical version-1 model.
SDK writers attach a record to supplied image data while preserving the
drawing. Readers recover the record or the raw text.

```sh
npm run build
node examples/source-metadata.mjs > recovered.ink
cmp examples/sequence.ink recovered.ink
```

The record contains `version: 1`, `producer: 'inkstick'`, a model or source,
and optional `expandedSource`, `renderer`, document identity and render
fingerprint. `extractSource(image, { expanded: true })` prefers the expanded
reader input when it is present. Use `validate(record.model)` before
working with extracted canonical data.

SVG stores compressed UTF-8 JSON in an SVG metadata element. A PlantUML
processing instruction carries compatible source when available. PNG
stores compressed UTF-8 text in `iTXt` chunks. The reader also accepts
PlantUML's historical SVG source comment, and PNG's Latin-1 `tEXt` and
`zTXt` carriers. In a native PlantUML image with both original and expanded
text, the reader returns the two source envelopes.
[SVG 2 §5.8](https://www.w3.org/TR/SVG2/struct.html#MetadataElement) ·
[PNG Third Edition §§11.3.3.2–11.3.3.4](https://www.w3.org/TR/png-3/#11iTXt) ·
[PlantUML server metadata](https://plantuml.com/server#metadata)

Image data is limited to 128,000,000 bytes. Text records and decompressed
payloads are limited to 8,000,000 bytes. The SDK reports malformed,
unsupported, missing or oversized source through `ImageMetadataError`.

## Attach source while rendering

`render`, `renderSvg`, `renderPng`, the page APIs and document exports
accept `{ metadata: true }`. SVG and PNG omit source by default.
Editable Excalidraw exports carry it by default. Set `metadata: false`
or use `--no-metadata` to omit it. The editor can move objects and edit
labels while the source record stays in its locked carrier.
[Editable scenes](excalidraw-scenes.md)

```js
import { renderPng, extractDiagramMetadata } from '@inkstick/core';

const image = await renderPng('Desk -> Locker: Scan ticket', { metadata: true });
const record = extractDiagramMetadata(image);
console.log(record.source);
```

Compiled models retain source in memory, outside their JSON representation.
The original source preserves its byte-order mark and line endings. The
expanded source contains the normalized input for the chosen reader.
A structured or JSON copy carries its canonical model alone. A page image
retains its complete source and model. Named document exports carry their
document identity and the original source packet. SVG-to-PNG conversion
preserves the source record and explicit pixel density.

## CLI and MCP

```sh
node dist/cli.js render examples/sequence.ink --format png --metadata -o output/pickup.png
node dist/cli.js extract output/pickup.png -o output/pickup.ink
cmp examples/sequence.ink output/pickup.ink
node dist/cli.js extract output/pickup.png --model
```

By default, `extract` writes the original source to standard output.
Use `--expanded` for the normalized reader input, `--model` for the canonical
JSON or `--json` for the full record. These choices are mutually exclusive.
`--no-metadata` explicitly selects plain rendering.

Call MCP `inkstick_render` with `metadata: true` to embed the record.
`inkstick_extract({ format: 'svg', image: SVG_TEXT })`,
`inkstick_extract({ format: 'png', image: PNG_BASE64 })`, or
`inkstick_extract({ format: 'excalidraw', image: SCENE_JSON })` returns
`{ ok: true, metadata }` on success. MCP accepts canonical PNG Base64 and
limits decoded image data to 16,000,000 bytes. Extraction evaluates no
embedded directives or script content.

[Incremental image receipts](source-freshness.md) compare current source and rendering options.
