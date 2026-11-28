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
