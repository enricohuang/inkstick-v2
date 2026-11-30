# Compact dotted Class relationships

A dotted row such as `Parcel.Manifest` draws an unheaded dashed
association. One dot favors a horizontal placement. Two or more dots
favor a vertical placement. Add a colon and caption after the target.

```plantuml
Parcel.Manifest: checks its seal
Manifest ..Archive : records inspection
```

Use `class Parcel.Manifest` to declare `Manifest` in namespace
`Parcel`. An explicit relationship shaft keeps the complete qualified
endpoint. A space before the colon in `Parcel.Manifest : seal` adds a
member to that qualified classifier. Use `Parcel .Manifest : seal`
when you want the caption on a dotted association.

Run `npm run examples -- source-compact-dotted-relationships` to
render the [complete example](../examples/source-compact-dotted-relationships.ink).

[PlantUML Class relationships](https://plantuml.com/class-diagram#relations-between-classes)
