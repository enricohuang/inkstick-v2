# Quickstart

Use Node.js 22 or later. Build from the repository to use the CLI and follow the
examples in this handbook.

```sh
git clone https://github.com/enricohuang/inkstick-v2.git
cd inkstick-v2
npm ci
npm run build
```

Run the rest of the commands from the checkout root.

## Render your first diagram

The example declares two classes. The generalization arrow points from
`Article`, the specific class, to `Entry`, the general class.

<<< ../examples/class.ink

Render the [checked-in source](https://github.com/enricohuang/inkstick-v2/blob/main/examples/class.ink)
and open `output/class.svg` in a browser.

```sh
node dist/cli.js render examples/class.ink -o output/class.svg
```

<img class="handbook-diagram" src="../docs/previews/class.png" alt="Article has a generalization arrow pointing to Entry" width="288" height="436">

## Validate and inspect the model

Use `validate` to check an input and `compile` to read the canonical model the
renderer receives. The JSON can be passed back to `render`.

```sh
node dist/cli.js validate examples/class.ink --json
node dist/cli.js compile examples/class.ink -o output/class.model.json
node dist/cli.js render output/class.model.json -o output/class-from-json.svg
```

For a syntax diagnostic, start with the reported source location and hint. Use
`diagram FAMILY` when text could be read as more than one diagram family.
[Compact reader selection](https://github.com/enricohuang/inkstick-v2/blob/main/docs/compact-reader-selection.md)

## Install from a local archive

You can install the built package in another Node project. Run `npm run pack:built`
from the checkout root. In the consuming project, install the archive path
printed by the command.

```sh
npm install /path/to/inkstick-core-0.1.0.tgz
npm exec -- inkstick version --json
```

The installed package provides `inkstick`, `inkstick-mcp`, and the
`@inkstick/core` JavaScript entry point. Replace `node dist/cli.js` with
`inkstick` in the following examples when the binary is on your path.

Continue with [core concepts](./concepts.md) to see why the same diagram can
come from several inputs. The [Class chapter](./class.md) builds on this example
with attributes, operations, and associations.
