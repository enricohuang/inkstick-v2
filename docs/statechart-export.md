# State Chart XML

Build Inkstick and run the example to export the locker diagram.

```sh
node examples/state-scxml.mjs > locker.scxml
node examples/state-scxml.mjs --diagnostics
```

The SDK accepts a canonical State diagram, a State builder or State text.
Use `exportScxml(input)` for the diagram profile. The XML retains State
hierarchy, directed transitions and passive caption facts. It records
guards, effects and special UML vertices in Inkstick attributes.
Diagnostics flag captions that exceed the portable SCXML event syntax.
Pass `metadata: true` to embed the canonical State model and supplied text.

The XML elements and transition roles follow sections 3.2 through 3.5
of the W3C SCXML 1.0 Recommendation. [SCXML 1.0](https://www.w3.org/TR/2015/REC-scxml-20150901/)

## Event-only profile

```sh
node examples/state-scxml.mjs --statechart > locker-events.scxml
```

Select `profile: 'statechart'` for event-only statecharts. A default
initial vertex selects one descendant destination. A shallow History
selects an immediate child and deep History can select a descendant.
Regions owned by one orthogonal State become parallel children. The
exporter rejects unsupported UML pseudostates, opaque expressions
and transitions leaving final states. Use literal dot-separated ASCII
event names such as `barcode.accepted`. See SCXML 1.0 §§3.4–3.7 and
3.10–3.12. [SCXML 1.0](https://www.w3.org/TR/2015/REC-scxml-20150901/)

## CLI and MCP

```sh
node dist/cli.js render examples/state.ink --format scxml -o locker.scxml
node dist/cli.js render examples/statechart.json --scxml-profile statechart -o locker-events.scxml
```

In the installed package use `inkstick render`. The stdio tool
`inkstick_render` accepts `format: "scxml"` and
`scxmlProfile: "diagram"` or `"statechart"`. It returns primary XML as
an `application/scxml+xml` resource plus diagnostics and artifact
metadata. The CLI reports errors before opening a destination.
