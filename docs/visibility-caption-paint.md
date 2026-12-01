# Paint for visibility glyphs

Use a `visibility-icon` rule to style the glyph on a Graph relationship
caption. Select a visibility value, an edge ID or a relationship kind. The
rule supports paint such as `color`, `background`, `width` and `fill`.

The glyph starts with the document's `visibilityIcons.styles` palette.
Matched rules can change that palette. The caption's own palette and
`labelPresentation.visibilityIconStyle` then apply in that order. The
same caption can override its size. Size zero prints the visibility symbol.

```sh
npm run examples -- relationship-visibility-paint
```

[Receipt exchange example](../examples/relationship-visibility-paint.json) · [PlantUML Style Evolution, Current Working Model](https://plantuml.com/style-evolution) · [OMG UML 2.5.1 §7.8.24, VisibilityKind](https://www.omg.org/spec/UML/2.5.1/PDF)
