# CLI, SDK, and MCP

Use the CLI in a shell or build job, the SDK inside a Node application,
or the MCP server from an agent client.

## Command line

From a built checkout, invoke `node dist/cli.js`. An installed package gives
you the same commands as `inkstick`.

| Command | Purpose |
| --- | --- |
| `validate FILE --json` | Check input and report located diagnostics. |
| `compile FILE -o diagram.json` | Save the canonical drawing model. |
| `render FILE -o diagram.svg` | Lay out and export a drawing. |
| `schema` | Write the canonical drawing schema to stdout. |
| `types --json` and `versions --json` | Inspect supported families and edition profiles. |
| `language --json` and `keywords --json` | Discover compact-source vocabulary. |
| `version --json` and `about` | Inspect the installed package and attribution. |

Use `-` to read from stdin. Specify an input format for streams whose
filenames would otherwise tell the CLI which reader to use. In a shell
pipeline, check the file before streaming its render output.

```sh
mkdir -p output
node dist/cli.js validate examples/sequence-parcel-pickup.ink --json &&
  node dist/cli.js render - --input-format text --format svg < examples/sequence-parcel-pickup.ink > output/pickup-piped.svg
```

[Batch input and stdin](https://github.com/enricohuang/inkstick-v2/blob/main/docs/cli-batches.md)
· [Let the CLI discover its capabilities](https://github.com/enricohuang/inkstick-v2/blob/main/docs/local-cli-discovery.md)

## JavaScript SDK

Import from `@inkstick/core` in an ESM file. The SDK exposes `parseDiagram`
for JSON input, `diagram` for typed builders, and rendering functions such as
`renderSvg` and `renderPng`. Save this file at the root of the built checkout
as `render-class.mjs`, then run `node render-class.mjs`.

```js
import { readFile, writeFile } from 'node:fs/promises';
import { parseDiagram, renderSvg } from '@inkstick/core';

const input = JSON.parse(await readFile('examples/class.json', 'utf8'));
const model = parseDiagram(input);
await writeFile('class.svg', await renderSvg(model, { renderer: 'excalidraw' }));
```

[Compare text, JSON, and a builder](./authoring.md) or read about
[native UML model resources](./concepts.md#drawing-and-native-modeling).

## MCP over stdio

Configure your MCP client to launch `node` with the absolute path to
`dist/mcp-cli.js` from your built checkout. An installed package also exposes
the `inkstick-mcp` executable.

Use `inkstick_validate` to check compact text or a JSON model, `inkstick_render`
to produce a diagram, and `inkstick_notations` to inspect supported input
families and options. Start with the included client.

```sh
node examples/mcp-stdio.mjs
```

The client opens a stdio transport, reads a Sequence source file, calls
`inkstick_validate`, and prints the structured result. For this input,
`ok` is true and the diagnostics array is empty. For an SVG, call
`inkstick_render` with the same `diagram` argument and `format: "svg"`.

[Runnable MCP client](https://github.com/enricohuang/inkstick-v2/blob/main/examples/mcp-stdio.mjs)
· [MCP and advanced examples](https://github.com/enricohuang/inkstick-v2/blob/main/README.md#local-mcp-server)
