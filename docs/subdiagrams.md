# Named child models

Use a `subdiagrams` catalog to store other version-1 diagram models under
a host diagram. Each entry has a `diagram` and an optional positive
`scale` through 64. A child keeps its own identifiers, UML edition,
styles and resources.

```sh
node examples/subdiagram-model.mjs > dispatch-model.json
inkstick validate dispatch-model.json
```

`SubdiagramSchema` and `SubdiagramsSchema` describe child records and
their catalog. Validate the whole tree so diagnostics identify child
paths such as `subdiagrams.handoff.diagram.events.0.to`. The tree
supports up to eight nested levels and 64 diagrams including the root.

[Runnable child model example](../examples/subdiagram-model.mjs) · [Version-1 JSON schema](../schema/diagram-v1.json)
