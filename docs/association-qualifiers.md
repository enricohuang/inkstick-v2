# Association qualifiers

On a canonical association, add ordered `sourceQualifiers` or
`targetQualifiers`. Each row has a name and can specify a type and
multiplicity. Its qualifier box attaches to that end of the association.
Use `sourceQualifierLabel` or `targetQualifierLabel` when the end carries
a display caption. Each end accepts a single form.

In compact Class or Object source, write
`Depot [bay: BayCode] -r-> "0..1" [dispatch window] Route`.
Use whitespace around each bracketed caption. The first caption follows
its owner and the last caption precedes the second owner. Arrow reversal
maps each caption to its original owning classifier.

Use `sourceQualifierTextStyle` or `targetQualifierTextStyle` for an
individual caption. A `qualifier` style rule can select a reusable font
by the owner's ID or stereotype. The drawing measures the qualifier
before it routes the association.

```sh
npm run examples -- association-qualifiers association-qualifiers-source
```

[Runnable compact qualifiers](../examples/association-qualifiers.ink) · [PlantUML Class, Qualified associations](https://plantuml.com/class-diagram#fbeb2067fcf011c5) · [OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)
