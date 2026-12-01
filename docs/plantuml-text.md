# Compact diagram source

Start with a [Class example](../examples/class.ink) or a [Sequence example](../examples/sequence.ink).
From a built checkout, compile the compact source to canonical JSON and
render the same diagram.

```sh
node dist/cli.js compile examples/class.ink
node dist/cli.js render examples/class.ink --format svg -o output/class.svg
```

Optional `@startuml` and `@enduml` delimit a single diagram. Multiple
envelopes compile as a document set. Use `diagram FAMILY` to select a
reader explicitly when the declarations and arrows are ambiguous.
[Document sets](document-sets.md)

Inspect the SDK inventory and compile its example for your diagram family.

```js
import { parseText, textCapabilities } from '@inkstick/core';

const source = textCapabilities.examples.sequence;
const model = parseText(source);
console.log(model.type);
```

MCP exposes the same source inventory under `inkstick_notations.text`.
Supply `umlVersion` to filter examples and gated capabilities for one
supported profile. Use `inkstick language --json` for stylesheet vocabulary.
[Source language queries](source-language.md) · [Agent authoring reference](agent-reference.md)

Use aliases and scoped paths to identify a node independently of its
caption. [Names and ownership in compact source](source-names.md)

Use shared stencils and explicit family selection for visual groups and
typed elements. [Description diagrams in compact source](description-source.md)

Use lifecycle, frame, note and page controls in an interaction.
[Author Sequence views](sequence-source-views.md)

Use branches, typed actions, and swimlanes in the
[Activity and Flowchart walkthrough](workflow-source-controls.md).

Use explicit families and stable operands to
[resolve compact source ambiguity](compact-reader-selection.md).

Use qualified State endpoints and measured Timing signals in the
[State and Timing walkthrough](state-timing-source.md).

The reader follows documented PlantUML syntax and uses original test
examples. Diagram semantics and rendering are implemented by Inkstick.
Recognized unsupported syntax is reported with its source location.
[PlantUML getting started](https://plantuml.com/starting)
