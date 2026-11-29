# Terminal text

Use `terminalWidth` when aligning labels in a monospace terminal.

```sh
node examples/terminal-width.mjs
```

```js
import { terminalWidth } from '@inkstick/core';

terminalWidth('貨物'); // 4
terminalWidth('e\u0301'); // 1
terminalWidth('👩‍💻'); // 2
```

One extended grapheme occupies a single span. Wide and fullwidth characters
and emoji occupy two cells. Ambiguous characters occupy one cell under the
Western terminal policy. Isolated combining marks occupy zero cells.
[Unicode UAX #11 §§4.2, 6.2 and 6.3](https://www.unicode.org/reports/tr11/tr11-44.html) · [Unicode UAX #29 §3.1.1](https://www.unicode.org/reports/tr29/tr29-47.html#Grapheme_Cluster_Boundary_Rules) · [Pinned Unicode data and notice](../third_party/unicode/PROVENANCE.md)

## Render a Sequence diagram

```sh
node examples/terminal-sequence.mjs
node examples/terminal-sequence.mjs atxt
```

```js
import { renderText } from '@inkstick/core';

const result = await renderText('Loader -> Dispatch: Stage pallet\nDispatch --> Loader: Bay assigned');
process.stdout.write(result.text);
console.log(result.columns, result.rows, result.model.type);
```

The default `utxt` format uses Unicode box drawing. `atxt` uses ASCII for
decorations. Both emit UTF-8 and keep Unicode captions. Terminal output uses
the Sequence layout's message direction, frame and Lifeline geometry. Color,
font faces and physical scale have no cell representation. When contours
overlap a caption, the caption stays visible. Colliding captions can move to
a nearby row and produce a `terminal-reflow` diagnostic.
[PlantUML ASCII Art format names](https://plantuml.com/ascii-art)

Graph endpoint views use a single cell in either format. Squares, circled
pluses and filled circles use `#`, `+` and `*` in ASCII, or `□`, `⊕`
and `●` in Unicode. Crow feet use `Y` and non-navigable ends use `X`.
Set `style.headColor` to `"none"` to keep the shaft alone.

```bash
inkstick render examples/graph-extended-ends.json --format utxt -o output/endpoint-views.utxt
```

## Render structural and workflow diagrams

```sh
node examples/terminal-class.mjs
```

The same SDK entry point accepts graph-backed Class, Object, Component,
Composite Structure, Package, Deployment, Use Case, Profile, Activity,
State, Communication, Interaction Overview and Flowchart diagrams. Shared
node geometry keeps member rows, scopes, guards, and connection directions.
Terminal shapes represent fine silhouettes and relationship ends with a
small set of directional and shape glyphs.

## Render a Timing diagram

```sh
node examples/terminal-timing.mjs
```

Timing tracks, ruler positions, and notes share their measured model with
SVG and PNG. The terminal view keeps authored tick captions, including
exact decimal strings, and uses a dashed trace for explicit gaps.

## Select and stream pages

```sh
node examples/terminal-pages.mjs
```

`renderText` draws the whole diagram. `renderTextPage(model, 2)` selects
one page, `renderTextPages(model)` collects up to 256 by default, and
`iterateTextPages(model)` streams. Sequence pages reuse global message
positions, numbering and active lifetimes. Each view resolves its own page
title, header and footer. Explicit page grids visit rows down each column
and cut at cell boundaries. A glyph that spans a grid cut is omitted from
both tiles. Output reports selected page identity and terminal dimensions.

## Export a named document set

```sh
node examples/terminal-documents.mjs
```

Use `iterateTextDocumentExports(source, { format: 'atxt' })` to stream named
artifacts. Each result includes the canonical source document identity, an
artifact name and its terminal text. Use `renderTextDocuments` for a bounded
array. Automatic selection expands Sequence logical pages and keeps a
standalone Class or other graph whole. Set `pages: 'all'` for physical grids,
`document` for a named document, or `page` for one selected page. The
[document-set naming rules](document-sets.md) govern suffixes and collisions.

## CLI and MCP

```sh
printf 'Loader -> Dispatch: Stage pallet\n' | inkstick render - --format utxt
inkstick render examples/sequence-page-templates.ink --format atxt --page 2 -o dispatch.atxt
inkstick render examples/parcel-document-set.puml --format utxt --output-dir output/terminal
```

With MCP, call `inkstick_render` with `format: "utxt"` or `format: "atxt"`.
The tool returns UTF-8 text resources and structured dimensions in terminal
cells. Use `document`, `page` or `pages` to select outputs. MCP limits a request
to 64 outputs and 16 million UTF-8 bytes.

[Creole display markup](rich-text.md) is projected to printable captions
before measuring terminal cells. Formatted rows interpret markup in link captions. Canonical models retain
the link source.

For a caption with [Creole blocks](rich-text.md), terminal tables separate
cells with ` | `. Lists retain levels and numbering, and trees retain
their marker prefixes. The same canonical caption can carry inline styles.

```sh
node examples/rich-terminal.mjs
```
