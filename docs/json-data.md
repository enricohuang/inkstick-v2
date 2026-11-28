# Display ordered JSON in Class and Object diagrams

Use a JSON data node to attach a request, configuration or record to an
ordinary structural diagram. Give it its own node ID and attach edges to
that ID. Render the included example after building the package.

```sh
node dist/cli.js render examples/class-json-data.json -o output/class-json-data.svg
node dist/cli.js render examples/class-json-data.json --format utxt -o output/class-json-data.txt
```

In canonical version 1, use `kind: "object"`, `objectNotation: "json"` and
a `jsonData` tree. An object has an ordered `entries` array of `{key, value}`
pairs. An array has `items`. Scalar types are `string`, `number`, `boolean`
and `null`. A number's `value` is its JSON spelling as a string. The example
keeps both `route` entries and a batch ID beyond JavaScript's exact integer
range. This representation retains repeated names and authored order through
rendering and metadata round trips. [RFC 8259 §§4–7](https://www.rfc-editor.org/rfc/rfc8259.html#section-4)

From JavaScript, use the builder with ordinary JSON values.

```js
import { diagram, renderSvg } from '@inkstick/core';

const manifest = diagram('class')
  .class('Desk')
  .json('Manifest', 'Request data', { route: 'North', labels: ['Dock', true, null] })
  .connect('Desk', 'Manifest', 'directed-association');
const svg = await renderSvg(manifest);
```

`jsonData(value)` converts ordinary acyclic JavaScript JSON. Use the
ordered tree directly to supply duplicate names and number spellings.
`JsonDataSchema` checks the fields, and `jsonDataText(tree)` prints its
authored order. Each canonical tree allows 40 levels, 25,000 values and
8,000 UTF-16 units per string or key.

Nested data stays inside measured table rows. Class and Object diagrams
can link to the whole data node. The same table geometry drives both SVG
backends and terminal drawing. The diagram's text format also applies to
table captions. [PlantUML Object Diagram, Display JSON Data on Class or Object diagram](https://plantuml.com/object-diagram)

## Read a compact data declaration

Use `json Payload` with a JSON value beginning on the same line. A quoted
heading takes an alias, as in `json "Request envelope" as Request`.
Object entries can span lines. Keep array and scalar roots on one line
or nest them within the multiline object. Write an empty object across
two lines. Use double quotes and ordinary JSON escapes in the data.

```sh
node dist/cli.js compile examples/class-json-source.ink
node dist/cli.js render examples/class-json-source.ink -o output/class-json-source.svg
```

`Request::region` in a relationship selects the same whole panel as
`Request`. This also works for an absent data key. The JSON keys are
data inside the panel and the source name identifies the UML endpoint.
Use ordinary package scopes for panels that belong to a Class or Object
namespace. A declared panel can replace an inferred relationship endpoint.
Use distinct aliases for separate explicit declarations.

The preprocessor can provide the data value before the JSON declaration
is read. This example retains both values for `lane`.

```plantuml
@startuml
!$draft = {"lane":"East"}
!$updated = %json_add($draft,"lane","West")
class Dispatch
json Routes $updated
Dispatch --> Routes
@enduml
```

[JSON preprocessing functions and runnable examples](preprocessing.md)

## Color a data panel

Put a color such as `#aliceblue` before the JSON value. A gradient such as
`#lightblue|lightyellow` gives the same panel a two-color background.
The compact header accepts one background clause after any stereotype.
Canonical JSON and the builder also accept `style.background` and
`style.fill` to specify a solid color or a seeded pattern.

```sh
node dist/cli.js render examples/json-panel-paint.ink -o output/json-panel-paint.svg
node dist/cli.js render examples/json-panel-pattern.json -o output/json-panel-pattern.png
```

Background painting shares the measured panel outline. Key and value
dividers follow the table layout in SVG, image and terminal exports.
[PlantUML Colors](https://plantuml.com/color) · [SVG 2 §13, Painting](https://www.w3.org/TR/SVG2/painting.html)
