# Mandatory member markers

Set `mandatory: true` on a member row to draw the Information
Engineering dot. The flag leaves the member's UML visibility and
multiplicity in their own fields. A size-zero palette shows the
leading star as text. A raw row can also begin with one star.

Set `visibilityIcons.styles.mandatory` for the document or member owner.
Use `mandatoryIconStyle` on a specific member. A general
`visibility-icon` rule can supply paint for the dot.

In compact source, put a single `*` before the member. Write
`* **required label**` to combine the marker with bold text. The same
notation works in ordinary Class rows, Entity rows, Object slots and
Enum display sections. Member notes still select the authored name.

```sh
npm run examples -- mandatory-member-glyphs
npm run examples -- source-mandatory-members
```

[Receiving seal JSON](../examples/mandatory-member-glyphs.json) · [Receiving register compact source](../examples/mandatory-member-source.ink) · [PlantUML Information Engineering, Entities](https://plantuml.com/ie-diagram) · [OMG UML 2.5.1 §7.5.3.2, Multiplicities](https://www.omg.org/spec/UML/2.5.1/PDF)
