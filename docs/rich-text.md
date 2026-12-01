# Inline display text

```sh
node examples/rich-inline.mjs
```

`parseRichText` interprets simple Creole and legacy tags into text runs with
style objects. `richPlainText` extracts the printable caption. Use these
helpers on presentation strings.

```js
import { parseRichText, richPlainText } from '@inkstick/core';

parseRichText('**Parcel** <color:navy>confirmed</color>').runs;
richPlainText('Route <U+221E>');
```

The scanner recognizes `**bold**`, `//italic//`, `__underline__`,
`--strike--`, `~~wave~~` and `""monospace""`. The tilde escapes the
following marker character. Tags support decoration colors, foreground
and background, font and size, and subscript and superscript. An unknown
tag or an unpaired Creole marker stays literal. Open legacy tags may
span multiple lines. Unicode escapes decode decimal and hex spellings
that can be represented in XML 1.0.
[PlantUML Creole](https://plantuml.com/creole) · [XML 1.0 Fifth Edition §2.2](https://www.w3.org/TR/xml/#charsets)

## Inline links

An inline link uses `[[target label]]` or `[[target{Tooltip} label]]`.
The target is the printed text when the label is omitted. A tooltip without
a target can use `[[{Tooltip} label]]`. Quote a target with braces or spaces.
The parser preserves the link label literally and returns its target and
tooltip in the run's metadata. Link parsing makes no network requests.
[PlantUML hyperlink format](https://plantuml.com/link)

## Prepare a static SVG resource

Run `node examples/svg-sprite-snapshot.mjs` to import an SVG string into
an object with `kind`, `width`, `height`, and `svg`. `svgSprite` uses the
dimensions of the `viewBox` when present. For a resource with caller-supplied
dimensions, validate the complete object using `SvgSpriteSchema`. Resource
references in the SVG use local fragments such as `url(#paint)`.
[SVG snapshot example](../examples/svg-sprite-snapshot.mjs) · [W3C SVG 2 §8.6](https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute)

## Encode bitmap sprites

Run `node examples/bitmap-sprite-codecs.mjs` to encode and decode a small
bitmap. Canonical `BitmapSprite` rows contain one uppercase hexadecimal
digit per pixel. `encodeSpriteData` and `decodeSpriteData` also handle
PlantUML's packed 4- and 8-level rows and raw Deflate tokens. Use
`SpritesSchema` to check a named set of bitmap and SVG resources together.
[Bitmap codec example](../examples/bitmap-sprite-codecs.mjs) · [PlantUML Sprites](https://plantuml.com/sprite) · [RFC 1951 §3](https://www.rfc-editor.org/rfc/rfc1951#section-3)

Use `imageToSprite(bytes, levels)` to convert PNG, JPEG, GIF or static SVG
into canonical grayscale rows. `spriteSource(snapshot, { name, compressed })`
generates a compact declaration using those rows. Set `compressed: true`
to emit the one-line form.

Run `node examples/image-to-sprite.mjs > dock-sprite.ink`.
[Encode a dock sprite](../examples/image-to-sprite.mjs) · [PlantUML Encoding Sprite](https://plantuml.com/sprite)

## Measure and tint a sprite

Run `node examples/sprite-reference-metrics.mjs` to parse scale and color
options and measure a bitmap and SVG at the same text size. Pass the
reference body, such as `$mark{scale=0.25,color=navy}`, to
`spriteReference`. The bitmap footprint rounds to whole logical pixels.
The SVG footprint retains fractional dimensions.
[Sprite metrics example](../examples/sprite-reference-metrics.mjs) · [PlantUML Sprites, Changing colors](https://plantuml.com/sprite)

## Inspect sprite references in captions

Run `node examples/rich-sprite-runs.mjs` to inspect a caption with a
linked sprite. `parseRichText` returns `sprite` on the graphic run
along with its inherited color, font size, link and zero-based source
offset. `richPlainText` returns the caption's printable text.
[Rich sprite example](../examples/rich-sprite-runs.mjs) · [PlantUML Sprites](https://plantuml.com/sprite) · [PlantUML hyperlink format](https://plantuml.com/link)

## Draw bitmap sprites in captions

Set `textFormat` to `creole` and add the bitmap to the diagram's `sprites`
record. Use its resource name in a caption, such as `Packed <$seal>`.
A modifier such as `<#teal$seal*2>` tints and scales the instance.
Repeated references reuse one drawing definition per resource and tint.
Run `npm run examples -- bitmap-sprite-captions`.
[Bitmap sprite captions](../examples/bitmap-sprite-captions.json) · [PlantUML Defining and using sprites](https://plantuml.com/sprite)

## Declare a bitmap in compact source

Use `sprite $seal {` followed by hexadecimal rows and a separate `}`.
This form infers the width from the first row and the height from the
row count. For packed 4- and 8-level rows, provide a format such as
`[3x4/4]`. A format ending in `z` takes a raw Deflate token. Captions can
reference a declaration anywhere in the same diagram using `<$seal>`.
Run `npm run examples -- source-bitmap-sprites`.
[Seal acknowledgement](../examples/source-bitmap-sprites.ink) · [PlantUML Defining and using sprites and Encoding Sprite](https://plantuml.com/sprite)

## Draw a static SVG sprite

Place an `svgSprite` snapshot in the same `sprites` record and use its
name in a Creole caption. Its viewport can scale to fractional dimensions.
Local gradients and reuse remain inside the embedded image. Authored
SVG paints take effect by default. An explicit reference tint recolors
concrete paints, including gradient stops.
Run `npm run examples -- svg-sprite-captions`.
[SVG sprite captions](../examples/svg-sprite-captions.json) · [PlantUML Inline SVG sprite](https://plantuml.com/sprite) · [SVG 2 §2.3](https://www.w3.org/TR/SVG2/conform.html#processing-modes-for-svg-sub-resource-documents)

In compact source, start a declaration with `sprite $signal <svg ...>`.
The resource can span multiple lines through its outer `</svg>`.
Use `viewBox` or numeric dimensions on the SVG itself and local fragment
references for its paint and geometry.
Run `npm run examples -- source-svg-sprites`.
[Dock signal status](../examples/source-svg-sprites.ink) · [PlantUML Inline SVG sprite](https://plantuml.com/sprite)

Use `validate` to locate a missing sprite name, invalid bitmap scale, or
oversized footprint. A missing name leaves its sprite position empty and
reports `rich-sprite-missing`. The scale of a bitmap must be positive.
An SVG sprite may use a zero scale to suppress its display.
Run `node examples/sprite-source-diagnostics.mjs`.
[Sprite diagnostics example](../examples/sprite-source-diagnostics.mjs)

## Capture an inline image

Run `node examples/inline-image-snapshot.mjs` to capture a PNG as an
`InlineImage`. `inlineImage` accepts PNG, JPEG and GIF bytes, static SVG,
and image data URLs. Its raster snapshot contains the original Base64
bytes, media type, and intrinsic pixel dimensions. Use `ImagesSchema`
to validate a group of snapshots keyed by source name.
[Inline image snapshot](../examples/inline-image-snapshot.mjs) · [RFC 2397 §2](https://www.rfc-editor.org/rfc/rfc2397#section-2)

Pass `img:"dock map.png"{scale=0.5}` to `imageReference` to keep a
space inside the source name and select a scale. `imageFootprint`
measures that reference against a captured image. Raster extents round
to whole logical pixels. Static SVG extents may be fractional.
Run `node examples/inline-image-viewport.mjs`.
[Inline image viewport](../examples/inline-image-viewport.mjs) · [PlantUML Creole, Legacy HTML](https://plantuml.com/creole)

To inspect an image in a caption, pass the full `<img:...>` tag to
`parseRichText` with the surrounding text. The graphic run records its
source key, scale, style and offset. Canonical `images` stores captured
resources under those source keys. `validate` locates unresolved names
and invalid footprints in the caption.
Run `node examples/inline-image-caption.mjs`.
[Image caption example](../examples/inline-image-caption.mjs) · [PlantUML Creole, Legacy HTML](https://plantuml.com/creole)

To draw the caption, use the same capture as part of the diagram model.
Both renderers embed the captured content in SVG and use the first decoded
frame of a raster image in static exports. Repeated captions share a single
embedded image. An unresolved local source displays `(Cannot decode)`.

Run `npm run examples -- inline-image-captions`.
[Dock checkpoint captions](../examples/inline-image-captions.json) · [SVG 2 §2.3](https://www.w3.org/TR/SVG2/conform.html#processing-modes-for-svg-sub-resource-documents)

Use `diagramImageUses(input)` to list the captions that refer to images.
Each result identifies the canonical field, source key, scale and span
within the caption. Offsets count JavaScript string positions after
normalizing line endings to LF. Set `richOnly: true` to inspect only fields
with effective Creole formatting.

Run `node examples/inline-image-uses.mjs`.
[Discover image uses](../examples/inline-image-uses.mjs)

When compiling compact source, pass captured images in `options.images`
or a synchronous `options.image` resolver. Inkstick resolves each source
key once per diagram, using a supplied capture first, then an inline data
URL or the resolver. The resolver receives the authored source key and
its physical location. The resulting diagram carries its image data for
offline rendering.

Run `node examples/compile-image-caption.mjs > dock.svg`.
[Compile and draw an image caption](../examples/compile-image-caption.mjs) · [RFC 2397 §2](https://www.rfc-editor.org/rfc/rfc2397#section-2)

Use `await resolveDiagramImages(model, resolver)` when capture requires an
asynchronous service. Pass the compiler's `sourceMap` to the resolver call
to retain the physical location in requests and errors. Existing captures
take precedence, and an undefined result leaves the original image slot
with its visible placeholder.

Run `node examples/resolve-image-captions.mjs > schedule.svg`.
[Resolve captions from an asynchronous source](../examples/resolve-image-captions.mjs)

`createFileImageResolver({ baseDirectory, paths })` looks beside the authored
file, then in the configured search paths. `createWebImageResolver()`
accepts HTTP(S) references and resolves a relative source against its HTTP(S)
authoring URL. Supply either as a capability to the authoring calls above.
Both enforce the inline image byte budget before capture.

Run `node examples/file-image-captions.mjs > dock.svg`.
[Resolve a local image](../examples/file-image-captions.mjs) · [Fetch §4.5](https://fetch.spec.whatwg.org/#http-redirect-fetch)

Pass an async image resolver directly to `compileTextAsync` or
`compileDocumentSetAsync` to capture images during authoring. The compiler
expands the source once, then resolves the captions in each independent
diagram. Failures carry the physical caption location and existing source
logs.

Run `node examples/async-image-authoring.mjs`.
[Compile an image across an asynchronous include](../examples/async-image-authoring.mjs)

The CLI captures image references when compiling, validating or rendering
compact source. Local paths resolve relative to the physical source file,
with `--include-path` as fallback. A relative image in an HTTP(S) include
resolves against that include's URL. You can save the compiled JSON and
use it to render the same images offline.

```sh
inkstick compile examples/source-inline-images.ink -o dispatch.json
inkstick render dispatch.json -o dispatch.svg
```

[Compact source with a local image](../examples/source-inline-images.ink)

Stdio MCP accepts portable image snapshots in `preprocess.images`.
Use the source's written image name as the key, and a snapshot made with
`inlineImage` as the value. Validation, rendering and freshness checks
accept the same resource object.

```sh
node examples/source-image-mcp.mjs > dispatch.svg
```

[Render a supplied image over MCP](../examples/source-image-mcp.mjs)

A source library can bundle a caption and its image in the same ZIP or
JAR. A caption inside an imported member resolves the image relative to
that member. Compilation captures the image and gives it a portable key,
so libraries can use the same filename for different graphics.

Run `node examples/archive-image-captions.mjs > dispatch.svg`.
Add `--async` to use the same pack through asynchronous authoring.
[Draw an archive-owned image](../examples/archive-image-captions.mjs) · [PlantUML Preprocessing, Building custom library](https://plantuml.com/preprocessing)

## Look up Open Iconic artwork

`openIconicNames` lists the available names and `getOpenIconic(name)`
returns the original 8 by 8 SVG viewport. Names are case sensitive.
Run `node examples/open-iconic-inspect.mjs` to look up the `check` icon.
[Lookup example](../examples/open-iconic-inspect.mjs) · [Open Iconic notice](../THIRD_PARTY_NOTICES.md#open-iconic)

`iconReference('&check{scale=0.5,color=navy}')` parses the source name
and modifiers. Pass the parsed reference and a caption size to
`iconFootprint` to get its reserved width and height.
Run `node examples/open-iconic-measure.mjs`.
[Open Iconic measurements](../examples/open-iconic-measure.mjs) · [PlantUML Creole, OpenIconic](https://plantuml.com/creole)

With Creole captions enabled, write `<&check>` inline. A caption can
scale and tint the original path and use an icon inside a link. A missing
case-sensitive name leaves the position empty and reports
`rich-icon-missing`.
Run `npm run examples -- open-iconic-captions`.
[Dispatch readiness captions](../examples/open-iconic-captions.json)

Use `listopeniconic` on its own in a compact document to draw the entire
catalog and its attribution. Put a separate diagram in another
`@startuml` block if you need both in the same file.
Run `npm run examples -- source-open-iconic-catalog`.
[Compact icon catalog](../examples/source-open-iconic-catalog.ink) · [PlantUML Creole, OpenIconic](https://plantuml.com/creole)

## Inspect the emoji catalog

`emojiCode(name)` resolves a case-insensitive alias to the artwork's
Unicode filename. `emojiNames` lists accepted names and codes. Use
`getEmoji(name)` to read the original SVG and `emojiAttribution` to
credit the artwork. Run `node examples/emoji-catalog.mjs smile`.
[Emoji lookup example](../examples/emoji-catalog.mjs) · [Emoji notices](../THIRD_PARTY_NOTICES.md#twemoji-artwork-and-gemoji-metadata)

`emojiReference(':smile:')` reads a named or numeric reference. The
`#0` prefix requests grayscale and a color name or RGB prefix requests
a tint. Use `emojiFootprint(size)` to measure the requested caption slot.
Run `node examples/emoji-reference.mjs`.
[Emoji reference example](../examples/emoji-reference.mjs) · [PlantUML Creole, Emoji](https://plantuml.com/creole)

In a Creole caption, `<:smile:>` and `<:1f604:>` use the same artwork.
Emoji runs reserve a square inside the line and can carry caption links.
SVG drawings with emoji add visible linked credit and include the artwork
license even when editable source metadata is disabled.
Run `npm run examples -- emoji-captions`.
[Dispatch emoji captions](../examples/emoji-captions.json) · [Emoji notices](../THIRD_PARTY_NOTICES.md#twemoji-artwork-and-gemoji-metadata)

Use `<#0:smile:>` to draw grayscale artwork or `<#teal:smile:>` to
apply a color. Chromatic tints retain lightness differences between the
original paints. Plain, grayscale and tinted instances keep the same
caption dimensions.
Run `npm run examples -- emoji-palette`.
[Emoji palette example](../examples/emoji-palette.json) · [HSLuv](https://www.hsluv.org/)

PNG stores the full artwork notice in its `Copyright` text field.
PDF includes the full notice as `inkstick-emoji-license.txt`, once per
document. Both are available independently of editable source metadata.

```sh
inkstick render examples/emoji-palette.json --no-metadata -o indicators.png
inkstick render examples/emoji-palette.json --no-metadata -o indicators.pdf
```

[PNG Third Edition §11.3.3.4](https://www.w3.org/TR/2025/REC-png-3-20250624/#11iTXt) · [PDFKit embedded files](https://pdfkit.org/docs/attachments.html)

EPS and LaTeX retain the artwork notice in UTF-8 comment records. Visio
XML includes it in the document description. The HTML catalog keeps the
notice in its embedded SVG overview when the drawing contains emoji.

```sh
inkstick render examples/emoji-palette.json --no-metadata -o indicators.eps
inkstick render examples/emoji-palette.json --no-metadata -o indicators.tex
inkstick render examples/emoji-palette.json --no-metadata -o indicators.vdx
inkstick render examples/emoji-palette.json --no-metadata -o indicators.html
```

[EPS](eps-export.md) · [LaTeX](latex-export.md) · [Visio XML](vdx-export.md) · [HTML catalogs](html-catalogs.md)

Use `emoji 26` as a standalone compact source to draw a specimen table.
The argument selects a case-insensitive prefix from `emojiCatalog`.
Omit it to use `26`. An empty match produces a located warning.

```sh
npm run examples -- source-emoji-catalog
```

[Emoji specimen source](../examples/source-emoji-catalog.ink) · [PlantUML Creole, Emoji](https://plantuml.com/creole)

## Render marked captions

```sh
node examples/rich-class.mjs > manifest.svg
```

Set `textFormat: "creole"` in canonical JSON or builder options when the
diagram uses these forms. Keep the same identifiers and relationship ends.
Labels retain their authored markup in the model. The SVG and PNG renderers
use the same font metrics to position and paint inline spans. SVG link
targets and tooltips belong to the caption that carries them. The default
`textFormat: "plain"` preserves markup characters literally.

Compact source selects Creole when it detects formatting on a display
caption. A malformed tag or unsupported target in that caption produces a
diagnostic at the source location. Explicit canonical Creole reports the
canonical path and the line and column within the caption.

```sh
inkstick render examples/rich-sequence.ink -o parcel-audit.svg
```

A header or footer can override the root format with its own `textFormat`.
For example, a plain diagram can use a bold header while preserving literal
asterisks on its nodes. Title and margin blocks reserve space for tall spans.
Terminal exports print the readable captions and retain the original strings
in their canonical models.

## Structured captions

Use `parseRichDocument` to inspect headings, lists, rules, and fenced code.
`richDocumentPlainText` extracts their printable content. The AST reports
zero-based source row indices. Numbered lists retain their counters across
ordinary paragraphs. A `<code>` fence on its own line preserves the spelling
and indentation of the enclosed text.
[PlantUML Creole block syntax](https://plantuml.com/creole)

```sh
node examples/rich-blocks.mjs
```

Table rows start with `|`. Prefix a cell with `=` for emphasis, or with
`<l>`, `<c>`, or `<r>` to select its alignment. `<#color>` sets the row or
cell background. `<#background,#border>` on the opening row selects the
grid border. Cells have independent inline styling. Use `<U+007C>` to
print a pipe within a cell.

Start a tree with an unindented `|_`. Subsequent marker rows use
indentation to set their level and retain branch continuity.
[PlantUML table and tree syntax](https://plantuml.com/creole)

```sh
node examples/rich-tables.mjs
```

The source reader selects Creole when a caption contains one of these block
forms. Tables allow up to 64 columns and lists allow 128 marker levels.
Unknown table paint names report a warning at the paint token and use white.

In graphical document titles, headers, and footers, tables share measured
columns and trees share connector axes. Code blocks use the bundled
monospaced face with eight-column tab stops. The document reserves the full
height of the structured caption before drawing the diagram.

```sh
node examples/rich-document.mjs > handoff.svg
```

Rectangular Class and Object captions can contain one formatted block.
Put the complete table, tree or code fence in a single JSON member string
to share its columns and indentation. The measured member band includes
the entire block and keeps its original member identity.

```sh
node examples/rich-classifier.mjs > manifest-class.svg
```

Sequence participant labels and message captions can use the same blocks.
Their measured height sets the available space above the arrow, and selected
logical pages use the globally measured interaction.

```sh
node examples/rich-interaction.mjs > handoff-sequence.svg
```
