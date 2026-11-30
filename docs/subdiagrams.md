# Embedded diagrams

Use a `subdiagrams` catalog to store other version-1 diagram models under
a host diagram. Each entry has a `diagram` and an optional positive
`scale` through 64. A child keeps its own identifiers, UML edition,
styles and resources.

Compact source follows the [PlantUML sub-diagram notation](https://plantuml.com/sub-diagram).
Write `{{` followed by a line break, then the child's own source. Close
with `}}` at the start of a logical line. In an inline message you can use
escaped line breaks, as in `Courier --> Dispatch: Accepted\n{{\nclass Receipt\n}}`.
The compiler records each child under `subdiagrams` and places the matching
Creole reference in the caption. The source preprocessor runs once before
the compiler gives each child its own reader scope.

Images in a child use the same explicit loader options as other captions.
Relative references retain their physical include-file origin. Each child
captures its own used assets, so a compiled diagram can render after the
loader is gone. In a local checkout, run
`node examples/subdiagram-image.mjs > dispatch-image.svg`.

```sh
npm run examples -- subdiagram-source
```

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
Static exports keep decoded child artwork visible. Print formats can keep
simple child views as vectors and composite nested artwork as a bounded
pixel snapshot. Hyperlinks inside the child image are passive.

For direct family layout, call `await prepareSubdiagrams(model, options)`
and pass the returned diagram into `layoutGraph`, `layoutSequence` or
`layoutTiming`, with the same renderer options. Prepared vectors stay out
of JSON. A child may occupy up to 8,192 logical pixels per side. Prepared
child vectors can total up to 16 million bytes per parent.

[Compact source example](../examples/subdiagram-source.ink) · [Runnable SDK example](../examples/subdiagram-model.mjs) · [Version-1 JSON schema](../schema/diagram-v1.json)
