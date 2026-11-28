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
