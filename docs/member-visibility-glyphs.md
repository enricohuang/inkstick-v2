# Visibility glyphs on Class and Object rows

Set `visibility` on an attribute, operation, or Object slot. Both
renderers use the same circle, square, diamond, and triangle shapes.
The default field glyph is hollow and the default method glyph is filled.
`displayKind` can choose a glyph for the row while preserving its
canonical attribute, operation or slot identity.

Set `visibilityIcons` on the document or individual node. Size zero
prints the visibility symbol. Set `visibilityIconStyle` on an individual
row for a custom outline or fill. A wrapped row shows its glyph once.
Member notes and relationships use the measured row height.

Set `filterAsField: true` when a method-shaped row should also match
field visibility filters. A row can match both field and method
filters while retaining its underlying slot or Feature. The field
filter defaults to matching field-shaped rows. A value of `false`
excludes the row from field visibility filters. The same field works
in `bodyPresentations` and a custom literal row's `presentation`.

An Object's whole fields control applies to its slots and custom
sections. The whole methods control leaves that pane visible. The
[receiving desk example](../examples/object-slot-visibility-filters.json)
hides a private `record()` slot through its field membership and
keeps the private `status()` slot visible.

```sh
npm run examples -- object-slot-visibility-filters
```

[Mandatory member markers](mandatory-member-glyphs.md) use the same
row geometry with a separate dot and palette.

```sh
npm run examples -- member-visibility-glyphs
```

[Receipt counter example](../examples/member-visibility-glyphs.json) · [PlantUML Class, Defining visibility](https://plantuml.com/class-diagram) · [OMG UML 2.5.1 §§7.8.24, 9.2.4.1 and 9.9.20](https://www.omg.org/spec/UML/2.5.1/PDF)
