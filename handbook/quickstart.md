<script setup>
import firstFigure from '../docs/previews/class.png';
</script>

# Quickstart

Draw two boxes and an arrow from Article to Entry. Read it as “an article
is a kind of entry.” In the Unified Modeling Language (UML), each box
names a **class**, a kind of thing. The triangular arrow points to the
more general class.

<DiagramFigure :src="firstFigure" :width="240"
  alt="Two boxes labeled Article and Entry, with the triangle at the Entry end of the arrow."
  caption="Your first diagram. Article specializes Entry." />

## Render your first diagram

Open a terminal with Git and Node.js 22 or later. Check the Node.js
version with `node --version`, then clone the repository and build the
command-line tool.

```sh
git clone https://github.com/enricohuang/inkstick-v2.git
cd inkstick-v2
npm ci
npm run build
```

Stay in the `inkstick-v2` directory. The file `examples/class.ink` is the
source for the diagram above. The two `class` lines name the boxes.
`--|>` is the text spelling for the triangular arrow, called
**generalization**.

<<< ../examples/class.ink

Run this command from that same directory. The path after `render` is
the source file. The `-o` option sets the output path, and the `.svg`
extension selects the image format.

```sh
node dist/cli.js render examples/class.ink -o output/class.svg
```

Open `output/class.svg` in your browser. Check that the triangle is at
Entry. This checkpoint tells you both the build and the first render
worked.

To render a snippet you copied from the book, save it as plain text in
`output/my-class.ink` and pass that path to `render`.

```sh
node dist/cli.js render output/my-class.ink -o output/my-class.svg
```

## Validate and inspect the model

Once the image opens, use `validate` to check the input and `compile` to
save the JSON Inkstick draws from. These commands use the bundled
example and render its compiled JSON to a second image.

```sh
node dist/cli.js validate examples/class.ink --json
node dist/cli.js compile examples/class.ink -o output/class.model.json
node dist/cli.js render output/class.model.json -o output/class-from-json.svg
```

The unchanged file reports `"ok": true` and an empty diagnostics list.
If you get a syntax error after editing, start with its line, column, and
hint. Use `diagram FAMILY` to select a reader when the text could describe
more than one kind of diagram.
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
