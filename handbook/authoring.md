# Write in text, JSON, or JavaScript

These three inputs describe the same relationship. Article specializes Entry.

## Compact text

The existing `examples/class.ink` file selects the Class reader and uses
aliases to reference each class. Run the commands in this chapter from the
[built checkout](./quickstart.md).

<<< ../examples/class.ink

```sh
node dist/cli.js compile examples/class.ink -o output/article-text.json
```

The compact source reader accepts selected PlantUML-compatible forms, including
the optional `@startuml` and `@enduml` envelope. Use `inkstick keywords`
and `inkstick language` to discover recognized vocabulary, and validate a
source file to check that a form applies in context.
[Compact source guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/plantuml-text.md)
· [Source vocabulary](https://github.com/enricohuang/inkstick-v2/blob/main/docs/source-language.md)

## JSON

Use stable IDs and explicit relationship kinds when generating an input.
The layout property below places the general class below the specific class.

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
node examples/class-builder.mjs > output/article-builder.json
node dist/cli.js render output/article-builder.json -o output/article.svg
```

The three JSON files carry the same normalized model. Compare the node IDs,
relationship kind, endpoints, and layout preference. The [Class chapter](./class.md)
explains the rendered arrow and extends the model with typed members and
multiplicities.
