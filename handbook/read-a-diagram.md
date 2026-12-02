<script setup>
import generalization from '../docs/previews/class.png';
import lookup from '../docs/previews/sequence.png';
</script>

# How to read a diagram

Start with the question the diagram answers. Then pick a labeled shape
and follow one line from end to end. Look at the arrowhead and any
caption on the line. The type of diagram tells you what those marks mean.

## Read a Class arrow

The diagram from Quickstart asks how two kinds of publication are related.
Each box names a class. Follow the line from Article to the hollow
triangle at Entry. Read this relationship as “an Article is a kind of
Entry.” UML calls it **generalization**.

<DiagramFigure :src="generalization" :width="230"
  alt="Article and Entry are class boxes. A line from Article ends with a hollow triangle at Entry."
  caption="The triangle identifies the more general class, Entry." />

The source line is `Article --|> Entry`. The `|>` at the Entry end
specifies the triangle you see. If a new layout moves the boxes, read
the triangle to find the general class.
[See the Class source and render command](./class.md#declare-two-classes).

## Read a Sequence arrow

Here the question is who sends a message and what comes back. The boxes
across the top name **participants**. A dashed **lifeline** extends down
from each box. Start with the upper message and follow its arrowhead
to the receiver's lifeline. The label **lookup** describes what Reader
sends to Library. Then read the reply beneath it.

<DiagramFigure :src="lookup" :width="440"
  alt="A solid lookup arrow goes from Reader to Library and a lower dashed found arrow goes from Library to Reader."
  caption="Read the messages from top to bottom. The lower arrow points back to Reader." />

The source line `Library --> Reader: found` gives the sender, receiver,
and caption for the reply. In the figure its arrow points left, because
Reader is the participant on the left.
[See the Sequence source and render command](./sequence.md#look-up-an-item).

## Check what you read

1. Suppose Entry moves above Article and keeps the hollow triangle.
   Which one is the general class?
2. Who receives **found**, and when does it occur relative to **lookup**?

::: details Check your answers
1. Entry. The triangle identifies the general class wherever the boxes sit.
2. Reader receives **found** after sending **lookup**. Follow the lower
   arrowhead to Reader.
:::

Next, follow [one system through several diagrams](./one-system-several-diagrams.md)
to see how each picture answers a different question.
