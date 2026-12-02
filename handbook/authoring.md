<script setup>
import equivalentFigure from '../docs/previews/class.png';
</script>

# Write in text, JSON, or JavaScript

The same diagram can start with a text file, a JSON object, or JavaScript
code. Each example in this chapter describes one relationship. Article is
a kind of Entry, so the hollow triangle reaches Entry in all three cases.

<DiagramFigure :src="equivalentFigure" :width="240"
  alt="Article and Entry are connected by a line with a hollow triangle at Entry."
  caption="The result to look for after rendering any of the three inputs." />

Start with text when you want to sketch by hand. JSON gives another tool
explicit fields to read or generate. Use JavaScript when your application
builds the diagram in code.

## Compact text

The existing `examples/class.ink` file selects the Class reader and uses
aliases to reference each class. Run the commands in this chapter from the
[built checkout](./quickstart.md).

<<< ../examples/class.ink

```sh
node dist/cli.js compile examples/class.ink -o output/article-text.json
```

Open the generated file to find two nodes, or boxes, and a single edge,
or relationship. The text arrow becomes an edge whose kind is
`generalization`.

The compact source reader accepts selected PlantUML-compatible forms, including
the optional `@startuml` and `@enduml` envelope. Use `inkstick keywords`
and `inkstick language` to discover recognized vocabulary, and validate a
source file to check that a form applies in context.
[Compact source guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/plantuml-text.md)
· [Source vocabulary](https://github.com/enricohuang/inkstick-v2/blob/main/docs/source-language.md)

## JSON

Read `nodes` to find the box IDs and captions. In `edges`, `from` is the
specific class ID, `to` is the general class ID, and `kind` selects the
relationship. The layout preference asks Inkstick to place Entry below
Article.

<<< ../examples/class.json

```sh
node dist/cli.js compile examples/class.json -o output/article-json.json
```

Run `node dist/cli.js schema` to retrieve the installed drawing schema.
[Full schema](https://github.com/enricohuang/inkstick-v2/blob/main/schema/diagram-v1.json)
· [Authoring reference](https://github.com/enricohuang/inkstick-v2/blob/main/docs/agent-reference.md)

## JavaScript

The builder's `.inherit()` takes the specific classifier first and the
general one second. `.build()` returns a model you can pass to the SDK
renderer or serialize. This example prints it as JSON.

<<< ../examples/class-builder.mjs{js}

```sh
mkdir -p output
node examples/class-builder.mjs > output/article-builder.json
node dist/cli.js render output/article-builder.json -o output/article.svg
```

All three JSON files describe the same model. You can pass any of
`output/article-text.json`, `output/article-json.json`, or
`output/article-builder.json` to `render`. Each picture has the same
two boxes and a triangle at Entry. The [Class chapter](./class.md)
adds attributes, operations, and counts to the picture.
