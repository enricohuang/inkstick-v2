# Recovering source from images

An SVG or PNG can carry authoring text and the canonical version-1 model.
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
