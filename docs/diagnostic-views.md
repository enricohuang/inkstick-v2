# Graphviz installation views

Request a Graphviz installation report with an empty Class presentation.
Rendering exercises the selected runtime with a small layout and displays
the installed version, status, and any diagnostic text.

The compact equivalent is a standalone `testdot` document.

```plantuml
@startuml
testdot
@enduml
```

Start `testdot` in the first column. Keep UML elements and document
headings in separate documents. Compilation records the request and
reporting starts when the request is rendered. Run
`npm run examples -- source-graphviz-check` for the [source example](../examples/source-graphviz-check.ink).

```js
import { diagram, graphvizDiagnosticReport, render } from '@inkstick/core';

const request = diagram('class', {
  emptyView: true,
  diagnosticView: { kind: 'graphviz' },
});
const { svg, diagnosticReport } = await render(request);
const check = await graphvizDiagnosticReport();
```

The check uses bundled WebAssembly by default. The application can select
a local executable through `RenderOptions.graphviz` and set its timeout
and fallback policy. A failed check still produces a readable image. The
structured report keeps the installation error. Canonical image metadata
retains the request so another render checks its own runtime.

Run `npm run examples -- canonical-graphviz-diagnostic-view` for the
[bundled runtime report](../examples/canonical-graphviz-diagnostic-view.json).
The XMI exporter rejects installation views because they contain no UML
elements to serialize.

Use `inkstick render examples/source-graphviz-check.ink --format utxt`
to display the same installation check in the terminal. The structured
SDK report remains available through `renderText()`.

`render --skip-fresh` probes again on each invocation. A matching
receipt returns `live-view` when compared with `checkImageFreshness()`.
Receipt comparison reads metadata and does not start a new check.

MCP clients can discover `diagnosticViews` through `inkstick_notations`
and submit the same request to `inkstick_render`. The response includes
`diagnosticReport` for a whole drawing or selected page. In a document
set, each output carries the report for its source document. The server
host selects the executable at startup.

[PlantUML Graphviz installation, Testing](https://plantuml.com/graphviz-dot) ·
[Graphviz Command Line](https://graphviz.org/doc/info/command.html)
