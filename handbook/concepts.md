<script setup>
import renamedFigure from '../docs/previews/class-headline.png';
import styledFigure from '../docs/previews/class-headline-excalidraw.png';
</script>

# Core concepts

In [Quickstart](./quickstart.md), you drew Article as one kind of Entry.
Now change what the first box says and follow what happens to the arrow.

## Source and canonical model

### Change a caption

Run the commands from the [built checkout](./quickstart.md). Copy the
original so you can experiment with it.

```sh
mkdir -p output
cp examples/class.ink output/class-headline.ink
```

Open `output/class-headline.ink` in a text editor. Replace
`class "Article" as Article` with `class "News article" as Article`
and save the file.

```sh
node dist/cli.js render output/class-headline.ink -o output/class-headline.svg
```

Expect a box labeled **News article**. The arrow still reaches Entry.
Compare your edit with this complete source. The command below the
snippet renders the checked-in version used for the figure.

<<< ../examples/class-headline.ink

```sh
node dist/cli.js render examples/class-headline.ink --renderer inkstick --scale 2 --no-metadata -o output/class-headline.png
```

<DiagramFigure :src="renamedFigure" :width="288"
  alt="News article points with a hollow triangle to Entry."
  caption="Read News article on the box. The relationship still uses the ID Article." />

The text in quotation marks is the **caption** a reader sees. The short
name after `as` is the **alias**. Inkstick uses that name as the element's
ID, so the arrow line can still refer to `Article`.

### Inspect the JSON Inkstick draws from

Compile the file you just edited.

```sh
node dist/cli.js compile output/class-headline.ink -o output/class-headline.json
```

If you skipped the edit, use `examples/class-headline.ink` as the input
path. In the resulting JSON, find `"id": "Article"` and
`"label": "News article"` in `nodes`. Then find `"from": "Article"` and
`"to": "Entry"` in `edges`. The label changed, and the edge kept the same
two IDs. This JSON is the **canonical model**, the data Inkstick uses to
draw the diagram. Text, JSON, and JavaScript can all produce it. The
[authoring chapter](./authoring.md) works through the same diagram in all
three formats.

## Model semantics and layout

A **relationship** records which elements are connected and what the
connection means. Generalization points from the more specific class to
the more general one. In this example, read the hollow triangle for the
Entry end. **Layout** determines where the boxes fit on the page.

Draw the checked-in version of the renamed example with a different
**renderer**, the part of Inkstick that measures the labels and draws the
picture.

```sh
node dist/cli.js render examples/class-headline.ink --renderer excalidraw --scale 2 --no-metadata -o output/class-headline-excalidraw.png
```

<DiagramFigure :src="styledFigure" :width="288"
  alt="The same News article and Entry boxes drawn with the Excalidraw renderer. The triangle still points to Entry."
  caption="The lettering and strokes change. Follow the triangle to the same Entry box." />

The name edit changed the model's displayed label. The renderer choice
changed how the same model was drawn. A **theme** supplies base colors and
other appearance defaults, and a **seed** makes sketch strokes repeatable
with the same input and rendering options. Explore those controls in
[Rendering and exports](./exports.md).

## Schema version and UML edition

In the compiled JSON, `version: 1` identifies Inkstick's drawing file
format. `umlVersion` identifies the edition of the diagram notation.
Inkstick defaults to UML 2.5.1. It uses the edition when deciding which
syntax and rules apply. A legacy Sequence diagram can contain basic
messages, for example. Combined fragments require a supported UML 2
edition.

```sh
node dist/cli.js versions --json
```

[Diagram JSON Schema](https://github.com/enricohuang/inkstick-v2/blob/main/schema/diagram-v1.json) ·
[UML edition notes](https://github.com/enricohuang/inkstick-v2/blob/main/docs/uml-editions.md)

## Drawing and native modeling

Use the drawing inputs in this book when your task is to create a view of
a system. If several diagrams must query or edit the same UML elements,
see Inkstick's native model resources. They give classifiers, properties,
and associations shared identities, and selected views can be projected
from them.

[Native resource guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md) ·
[Metamodel guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/metamodel.md)
