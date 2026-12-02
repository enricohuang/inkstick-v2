# CLI, SDK, and MCP

How will you reuse the diagrams? Use the command-line interface (**CLI**)
in a terminal or build job. Use the software development kit (**SDK**)
when a Node program creates the drawing. A compatible client can talk
to Inkstick's Model Context Protocol (**MCP**) server.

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

From the built checkout, check the parcel-pickup source before writing
an image. The `&&` runs the second command after a successful validation.
The `-` reads from standard input, and `--input-format text` tells Inkstick
how to read the stream since it sees no filename.

```sh
mkdir -p output
node dist/cli.js validate examples/sequence-parcel-pickup.ink --json &&
  node dist/cli.js render - --input-format text --format svg < examples/sequence-parcel-pickup.ink > output/pickup-piped.svg
```

Look for `"ok": true` in the validation result. Then open
`output/pickup-piped.svg` and follow the arrows to the approved and expired
branches.

[Batch input and stdin](https://github.com/enricohuang/inkstick-v2/blob/main/docs/cli-batches.md)
· [Let the CLI discover its capabilities](https://github.com/enricohuang/inkstick-v2/blob/main/docs/local-cli-discovery.md)

## JavaScript SDK

Run the example below from the built checkout. It reads `class.json`,
calls `renderSvg` from `@inkstick/core`, and writes the image to
`output/class.svg`. A Node application can use the same SDK calls to
produce a diagram from its own input.

<<< ../examples/class-svg.mjs{js}

```sh
node examples/class-svg.mjs
```

Open the file at the printed path and look for the triangle at Entry.

[Compare text, JSON, and a builder](./authoring.md) or read about
[native UML model resources](./concepts.md#drawing-and-native-modeling).

## MCP over stdio

Your MCP client starts the server process and exchanges messages over
its standard input and output, called **stdio**. In a client configured
to run this checkout, set the command to `node` and pass the absolute
path to `dist/mcp-cli.js` as its argument. A locally installed package
also provides the `inkstick-mcp` executable.

Use `inkstick_validate` to check compact text or a JSON model, `inkstick_render`
to produce a diagram, and `inkstick_notations` to inspect supported input
families and options. Try the included client from the built checkout.

```sh
node examples/mcp-stdio.mjs
```

The client reads a Sequence source file, starts the server, and sends
`inkstick_validate` the source as its `diagram` argument.

<<< ../examples/mcp-stdio.mjs{js}

The printed result should have `"ok": true` and an empty
`diagnostics` array. Once validation works, you can call
`inkstick_render` with the same `diagram` and `format: "svg"`.

[Runnable MCP client](https://github.com/enricohuang/inkstick-v2/blob/main/examples/mcp-stdio.mjs)
· [MCP and advanced examples](https://github.com/enricohuang/inkstick-v2/blob/main/README.md#local-mcp-server)
