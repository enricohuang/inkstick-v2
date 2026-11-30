# Named child models

Use a `subdiagrams` catalog to store other version-1 diagram models under
a host diagram. Each entry has a `diagram` and an optional positive
`scale` through 64. A child keeps its own identifiers, UML edition,
styles and resources.

```sh
node examples/subdiagram-model.mjs > dispatch-model.json
inkstick validate dispatch-model.json
inkstick render dispatch-model.json --format svg -o dispatch.svg
```

In a Creole caption, use `<diagram:handoff>` to place the child at its
measured size. The same child can appear more than once. Scale changes
the child's width and height independently of the surrounding font.
Plain captions display the literal tag. Terminal formats display
`[diagram:handoff]` in Creole captions.

`SubdiagramSchema` and `SubdiagramsSchema` describe child records and
their catalog. Validate the whole tree so diagnostics identify child
paths such as `subdiagrams.handoff.diagram.events.0.to`. The tree
supports up to eight nested levels and 64 diagrams including the root.

Rendering prepares each child before measuring the host. Each child keeps
its own page paint and contrast settings, with light or dark inherited when
the child leaves its color scheme implicit. An isolated SVG viewport keeps
local IDs and styles scoped and draws lettering with the selected backend's
font outlines. Wrap the whole reference in an inline hyperlink to make the
child drawing a link. The rendered scene retains child license notices and
stores the original child models when source metadata is enabled.

For direct family layout, call `await prepareSubdiagrams(model, options)`
and pass the returned diagram into `layoutGraph`, `layoutSequence` or
`layoutTiming`, with the same renderer options. Prepared vectors stay out
of JSON. A child may occupy up to 8,192 logical pixels per side. Prepared
child vectors can total up to 16 million bytes per parent.

[Runnable child model example](../examples/subdiagram-model.mjs) · [Version-1 JSON schema](../schema/diagram-v1.json)
