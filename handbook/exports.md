<script setup>
import inkstickFigure from '../docs/previews/class.png';
import excalidrawFigure from '../docs/previews/class-excalidraw.png';
</script>

# Rendering and exports

You have a diagram you can read. Now choose how to share it, how large it
should be, and whether the recipient can recover the model. Run the commands
from the [built checkout](./quickstart.md).

## Compare the two renderers

Follow the triangle to Entry in each image. The lettering and strokes
change between the pictures. Both come from the same source, so the
arrow still reaches the same box.

<<< ../examples/class.ink

```sh
node dist/cli.js render examples/class.ink --renderer inkstick --scale 2 --no-metadata -o output/class.png
node dist/cli.js render examples/class.ink --renderer excalidraw --scale 2 --no-metadata -o output/class-excalidraw.png
```

<div class="renderer-comparison">
  <DiagramFigure :src="inkstickFigure" :width="288"
    alt="Article specializes Entry, drawn with the Inkstick renderer."
    caption="Inkstick renderer, with Kalam lettering." />
  <DiagramFigure :src="excalidrawFigure" :width="288"
    alt="Article specializes Entry, drawn with the Excalidraw renderer."
    caption="Excalidraw renderer, with its sketch strokes and Excalifont derivative." />
</div>

Choose the drawing style with `--renderer`. Set `--theme` to change
base paint, such as paper or blueprint. Set a fixed `--seed` when you want
repeatable sketch strokes for the same input and options. For PNG,
`--scale 2` gives two output pixels per scene unit on each axis.
The SDK accepts a drawing style through the `renderer` option of
`renderSvg` and `renderPng`. [Renderer attribution](https://github.com/enricohuang/inkstick-v2/blob/main/THIRD_PARTY_NOTICES.md#excalidraw-drawing-and-excalifont)

```sh
node dist/cli.js render examples/class.ink --theme clean --seed 23 -o output/class.svg
```

## Choose an output

Use SVG for an image a reader can zoom on the web. Use PNG when the
destination expects pixels, such as a preview image. The file extension
in the output path selects the format. You can also pass `--format`.

### Try a larger PNG

```sh
node dist/cli.js render examples/class.ink --scale 1 -o output/article-1x.png
node dist/cli.js render examples/class.ink --scale 2 -o output/article-2x.png
```

Read the dimensions printed by each command. The second image has twice
the width and height in pixels. Open both to see the same Article to Entry
relationship. The larger PNG gives more pixels to the same marks.

### Find another format

| Output | Use |
| --- | --- |
| SVG | Vector diagrams for browsers and documentation. Set accessible titles and descriptions with SVG export options. |
| PNG | Raster previews and documents that require pixels. Increase resolution with `--scale`. |
| PDF, EPS, LaTeX | Print or document workflows with measured vector paths. |
| Excalidraw, VDX | Editable drawing exports. Excalidraw keeps supported geometry and text editable and flattens some visual effects. |
| HTML | Offline Class catalogs with links and an optional overview. |
| SCXML | A supported State diagram or event-only statechart export. |
| XMI | Supported drawing dialects and a separate native UML resource interchange path. |
| Terminal text | ASCII or Unicode previews for terminals. |

[Document export options](https://github.com/enricohuang/inkstick-v2/blob/main/docs/document-exports.md)
· [SVG accessibility](https://github.com/enricohuang/inkstick-v2/blob/main/docs/svg-accessibility.md)
· [Export sizing and paging](https://github.com/enricohuang/inkstick-v2/blob/main/docs/export-sizing.md)

## Keep recoverable source

If someone sends you a diagram saved with `--metadata`, its SVG, PNG, or
Excalidraw file can also carry authoring data. Think of that data as a
snapshot packed inside the file. Use `extract --model` to save its
canonical JSON. For an image alone, use `--no-metadata` when rendering.

```sh
node dist/cli.js render examples/sequence-parcel-pickup.ink --metadata -o output/pickup.svg
node dist/cli.js extract output/pickup.svg --model -o output/pickup.recovered.json
```

Open the recovered file and look for the same ordered `participants`
and `events` introduced in the [Sequence chapter](./sequence.md).

An editable scene preserves the author's model as a snapshot. Changes to the
drawing in Excalidraw leave the snapshot as authored.
[Source metadata](https://github.com/enricohuang/inkstick-v2/blob/main/docs/source-metadata.md)
· [Editable Excalidraw scenes](https://github.com/enricohuang/inkstick-v2/blob/main/docs/excalidraw-scenes.md)
