# Write in text, JSON, or JavaScript

These three inputs describe the same relationship. Article specializes Entry.

## Compact text

Save this as `article.ink`. In Sequence diagrams, the same text entry point
accepts participant declarations, message arrows, and interaction blocks.

```text
diagram class
class "Article" as Article
class "Entry" as Entry
Article --|> Entry
```

```sh
node dist/cli.js compile article.ink -o output/article.json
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

```json
{
  "version": 1,
  "type": "class",
  "nodes": [
    { "id": "Article", "kind": "class", "label": "Article" },
    { "id": "Entry", "kind": "class", "label": "Entry" }
  ],
  "edges": [
    {
      "from": "Article",
      "to": "Entry",
      "kind": "generalization",
      "layout": { "direction": "down", "priority": "normal" }
    }
  ]
}
```

Run `node dist/cli.js schema` to retrieve the installed drawing schema.
[Full schema](https://github.com/enricohuang/inkstick-v2/blob/main/schema/diagram-v1.json)
· [Authoring reference](https://github.com/enricohuang/inkstick-v2/blob/main/docs/agent-reference.md)

## JavaScript

Use ESM imports in an `.mjs` file. Call `.build()` to produce the canonical
model, then pass it to an SDK renderer or serialize it.

```js
import { writeFile } from 'node:fs/promises';
import { diagram, renderSvg } from '@inkstick/core';

const model = diagram('class')
  .class('Article')
  .class('Entry')
  .inherit('Article', 'Entry', { layout: { direction: 'down', priority: 'normal' } })
  .build();

await writeFile('article.svg', await renderSvg(model));
```

From the built checkout, run the three checked-in examples to compare the
canonical output.

```sh
node examples/class-text.mjs
node examples/class-json.mjs
node examples/class-builder.mjs
```

Read [CLI, SDK, and MCP](./tools.md) for integration examples.
