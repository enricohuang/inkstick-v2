# Graphviz installation views

Request a Graphviz installation report with an empty Class presentation.
Rendering exercises the selected runtime with a small layout and displays
the installed version, status, and any diagnostic text.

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

[PlantUML Graphviz installation, Testing](https://plantuml.com/graphviz-dot) ·
[Graphviz Command Line](https://graphviz.org/doc/info/command.html)
