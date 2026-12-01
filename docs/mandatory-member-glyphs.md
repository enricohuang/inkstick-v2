# Mandatory member markers

Set `mandatory: true` on a member row to draw the Information
Engineering dot. The flag leaves the member's UML visibility and
multiplicity in their own fields. A size-zero palette shows the
leading star as text. A raw row can also begin with one star.

Set `visibilityIcons.styles.mandatory` for the document or member owner.
Use `mandatoryIconStyle` on a specific member. A general
`visibility-icon` rule can supply paint for the dot.

```sh
npm run examples -- mandatory-member-glyphs
```

[Receiving seal example](../examples/mandatory-member-glyphs.json) · [PlantUML Information Engineering, Entities](https://plantuml.com/ie-diagram) · [OMG UML 2.5.1 §7.5.3.2, Multiplicities](https://www.omg.org/spec/UML/2.5.1/PDF)
