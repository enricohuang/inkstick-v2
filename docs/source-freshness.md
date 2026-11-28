# Check whether an SVG or PNG is current

A render fingerprint records the canonical model, bundled build identity,
renderer, format and selected raster scale, page and document. If the model
has authoring context, it also records the scope and the expanded source.
The compiler normalizes an initial UTF-8 BOM, line endings and outer blank
lines for these hashes. Interior source edits remain significant.

```sh
npm run build
node examples/source-freshness.mjs
```

The SDK stamps an already-rendered SVG with `withRenderFingerprint`.
Stamp the intermediate SVG before PNG conversion when checking a PNG.
Use `checkRenderFingerprint(image, fingerprint)` with a prepared receipt,
or `checkImageFreshness(image, modelOrText, options)` to prepare the current
receipt and compare it. A model parsed using an include resolver retains
its exact resolved reader input in memory. Pass it to both operations to
reuse a single compilation.

| Reason | Meaning |
| --- | --- |
| `fresh` | Carried model, source, build and selected options agree |
| `metadata-missing` | The image has no carried source/model record |
| `metadata-invalid` | Its record is malformed or disagrees with its model or renderer |
| `render-unverified` | Source metadata is present without a render fingerprint |
| `model-changed` | The canonical drawing model differs |
| `source-changed` | The current authored scope or expanded source differs |
| `engine-changed` | The rendering build or platform identity differs |
| `render-options-changed` | The image format or selected rendering options differ |

An independent source envelope has its own scope. An unchanged image can
retain a complete packet snapshot from its last successful render while its
local document remains current. Source receipts compare passive image
metadata. They do not authenticate picture bytes.

The independent implementation follows the incremental export workflow
documented for PlantUML's `checkmetadata` command-line option.
[PlantUML command-line documentation](https://plantuml.com/command-line)
