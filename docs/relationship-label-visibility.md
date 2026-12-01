# Visibility on relationship captions

Set `labelPresentation.visibility` to `public`, `private`, `protected`
or `package`. The visible glyph belongs to the caption. It leaves the
relationship kind, direction, and end Properties unchanged.

Use `visibilityIcons.size` for the diagram default and
`labelPresentation.visibilityIcons.size` to override it on one caption.
Size zero shows the corresponding text symbol. The glyph reserves space
beside the measured label, including wrapped lines and a reading arrow.

In compact Graph source, start the first row of a nonempty caption with
`+`, `-`, `#`, or `~`. Put a reading arrow before the visibility symbol
or at the end of that row. An escaped prefix such as `\+` stays in the caption.
Only the relationship caption receives the visibility annotation.

```sh
npm run examples -- relationship-label-visibility
npm run examples -- relationship-caption-visibility-source
```

[Tool loan JSON](../examples/relationship-label-visibility.json) · [Loan desk compact source](../examples/relationship-label-visibility.ink) · [OMG UML 2.5.1 §7.8.24, VisibilityKind](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Class, Visibility on compositions and aggregations](https://plantuml.com/class-diagram)
