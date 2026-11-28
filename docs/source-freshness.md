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

## Reuse local render outputs

```sh
node dist/cli.js render examples/sequence.ink --skip-fresh -o output/pickup.svg
node dist/cli.js render examples/sequence.ink --skip-fresh -o output/pickup.svg
node dist/cli.js render examples/sequence-page-collection.ink --skip-fresh --output-dir output/review
```

The CLI checks the current authoring input before it reads a prior image.
A cache hit preserves the file and its timestamp. Stale, malformed and
unstamped images are regenerated. Selected logical and physical pages use
their own render receipts, and independently named documents can reuse
unchanged output when a sibling changes. `--no-metadata` disables receipt
reuse. Standard output always emits the requested image. The legacy
`-checkmetadata` and `--checkmetadata` spellings select the same workflow.
[PlantUML command-line documentation](https://plantuml.com/command-line)

## Compare a supplied image in MCP

Call `inkstick_check_freshness` with `diagram`, `format` and `image`.
Provide SVG text for `format: 'svg'` or canonical PNG Base64 for
`format: 'png'`. Supply the same renderer, scale and document/page options
used to export the image. The tool accepts explicit `preprocess` modules
and variables for current source. It evaluates current authoring once,
then checks its selected receipt without laying out an image.

Select one artifact for a packet or grid, or pass `pages: 'whole'` for one
unsplit document. MCP accepts up to 16,000,000 decoded image bytes and
reports malformed input or ambiguous selection through diagnostics.
