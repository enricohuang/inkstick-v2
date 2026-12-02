<script setup>
import originalFigure from '../docs/previews/class.png';
import renamedFigure from '../docs/previews/class-headline.png';
import citationFigure from '../docs/previews/class-citation.png';
import styledFigure from '../docs/previews/class-headline-excalidraw.png';
</script>

# From source to drawing {#core-concepts}

In [Quickstart](./quickstart.md), you drew Article as one kind of Entry.
Use those two boxes to try three changes. Rename a box, give the arrow
a different meaning, and draw the same relationship in a different style.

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

<div class="figure-comparison">
  <DiagramFigure :src="originalFigure" :width="220"
    alt="Article points with a hollow triangle to Entry."
    caption="Before the edit, the upper box says Article." />
  <DiagramFigure :src="renamedFigure" :width="220"
    alt="News article points with a hollow triangle to Entry."
    caption="After the edit, the caption changes and the triangle stays at Entry." />
</div>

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
connection means. **Layout** chooses where the boxes go and how the lines
reach them. In these examples, the arrowhead shows the kind of relationship.

### Change what the arrow means

The renamed example still says a News article is a kind of Entry.
Try describing a citation instead. Copy the renamed source from the
[built checkout](./quickstart.md).

```sh
mkdir -p output
cp examples/class-headline.ink output/class-citation.ink
```

In the copy, replace `Article --|> Entry` with `Article --> Entry : cites`,
then save the file.

```sh
node dist/cli.js render output/class-citation.ink -o output/class-citation.svg
node dist/cli.js compile output/class-citation.ink -o output/class-citation.json
```

Expect an open arrowhead at Entry and the label **cites**. The two class
IDs are the same, but the model now gives the edge the kind
`directed-association` and the label `cites`. Compare your edit with
the full source below.

<<< ../examples/class-citation.ink

```sh
node dist/cli.js render examples/class-citation.ink --renderer inkstick --scale 2 --no-metadata -o output/class-citation.png
```

<DiagramFigure :src="citationFigure" :width="260"
  alt="News article connects to Entry with an open arrowhead and the label cites."
  caption="The line now says a News article cites an Entry. The two boxes still have the same captions." />

### Switch the renderer

Return to the renamed source with the original relationship. A
**renderer** measures the labels and draws the picture. These two commands
use the same input and draw it in two styles.

```sh
node dist/cli.js render examples/class-headline.ink --renderer inkstick --scale 2 --no-metadata -o output/class-headline.png
node dist/cli.js render examples/class-headline.ink --renderer excalidraw --scale 2 --no-metadata -o output/class-headline-excalidraw.png
```

<div class="figure-comparison">
  <DiagramFigure :src="renamedFigure" :width="220"
    alt="News article points with a hollow triangle to Entry in the Inkstick style."
    caption="The Inkstick renderer draws the renamed classes and their original generalization." />
  <DiagramFigure :src="styledFigure" :width="220"
    alt="News article points with a hollow triangle to Entry in the Excalidraw style."
    caption="The Excalidraw renderer changes lettering and strokes. The triangle still points to Entry." />
</div>

Switching the renderer leaves the model's captions, IDs, and relationship
intact. A **theme** supplies base colors and other appearance defaults,
and a **seed** makes sketch strokes repeatable with the same input and
rendering options. Explore those controls in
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
