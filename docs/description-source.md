# Description diagrams in compact source

## Declarations and reader selection

Component, Deployment, and Use Case diagrams share a set of drawing
stencils. A Component or Actor can carry a typed identity. A rectangle
or cloud can mark a visual group. An alias identifies the element in
relationships. A quote or bracket can supply its display caption.
Available shapes and their nesting rules are listed in
`textCapabilities.descriptionShapes` and `inkstick_notations.graph.descriptionShapes`.

```sh
node dist/cli.js compile examples/source-description-stereotypes.ink
node dist/cli.js compile examples/people-robustness-description-source.ink
```

Use `diagram FAMILY` when declarations could select several readers.
Use `allowmixing` in Class source to place typed classifiers beside
compatible stencils. [Mixed structural views](mixed-structural-views.md)

## Prose in stencils

An element's description can include measured rich text such as code,
tables, lists, and trees. A bracketed description captures its display
body. Close a multiline bracketed body on a separate row. JSON allows
ordered `descriptionSections` with independent headings and separators.

```sh
npm run examples -- description-box-prose
```

## Relationships and captions

Use `viewConnect` in the builder for a drawing-only connection between
visual endpoints. In compact source, arrow grammar and the selected
family determine whether a link has UML semantics. Two Use Cases can
use a dotted dependency caption `include` or `extend` to select the
corresponding relationship while retaining label text and its origin.
For a bare Description target, the first unquoted colon starts its
caption. Quote a whole path when the colons belong to the endpoint.

```sh
node dist/cli.js compile examples/business-description-source.ink
npm run examples -- description-colon-captions
```

[PlantUML Deployment stencils](https://plantuml.com/deployment-diagram) · [PlantUML Use Case syntax](https://plantuml.com/use-case-diagram) · [Boundary anchors](boundary-ports.md) · [Actor silhouettes](actor-silhouettes.md)
