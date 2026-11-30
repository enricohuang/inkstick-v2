# Generic classifier captions

Put angle brackets after a Class, Interface, Enumeration, or DataType
name or alias to give that classifier a display signature. The
comma-separated list can contain nested groups. Its
authored spacing is retained in the caption.

```plantuml
class Ledger<Key, Index<Receipt, Day>> {
  +reference: Key
}
class Archive {
  +reference: Key
}
Ledger::reference --> Archive::reference
```

JSON and the builder use `templateParameters` and optional
`templateCaption`. The parameters shown on a drawing keep the classifier
identity and its links. See [semantic resources](semantic-resources.md)
for resolved template behavior.

Run `npm run examples -- source-classifier-templates` for the
[source example](../examples/source-classifier-templates.ink).
[UML 2.5.1 §7.3.4](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Class, “Use generics”](https://plantuml.com/class-diagram).
