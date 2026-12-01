# Visibility on relationship captions

Set `labelPresentation.visibility` to `public`, `private`, `protected`
or `package`. The visible glyph belongs to the caption. It leaves the
relationship kind, direction, and end Properties unchanged.

Use `visibilityIcons.size` for the diagram default and
`labelPresentation.visibilityIcons.size` to override it on one caption.
Size zero shows the corresponding text symbol. The glyph reserves space
beside the measured label, including wrapped lines and a reading arrow.

```sh
npm run examples -- relationship-label-visibility
```

[Tool loan visibility captions](../examples/relationship-label-visibility.json) · [OMG UML 2.5.1 §7.8.24, VisibilityKind](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Class, Defining visibility](https://plantuml.com/class-diagram)
