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

An aliased quoted heading can end in a signature. For example,
`class "Shared ledger<Key,Value>" as Ledger` gives the box the heading
`Shared ledger` and keeps `Ledger` as the source alias. Put the signature
in the heading or after the alias. Rich markup in the heading keeps its
own display behavior.

Run `npm run examples -- source-quoted-classifier-templates` for the
[aliased index and ledger](../examples/source-quoted-classifier-templates.ink).

Use `skinparam genericDisplay old` to put signatures in the heading.
Use `new` or the default to display a dashed corner box. The last
unqualified setting applies to the entire sheet. A named skinparam scope,
stereotype qualifier, or CSS property produces a located warning.
An unknown setting selects the boxed display and produces a warning.

The diagram's `templateDisplay` field sets the default, and a classifier's
own value can override it. Run `npm run examples -- source-generic-display`
for the [inline view](../examples/source-generic-display.ink).

Run `npm run examples -- source-classifier-templates` for the
[source example](../examples/source-classifier-templates.ink).
[UML 2.5.1 §7.3.4](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Class, “Use generics”](https://plantuml.com/class-diagram).
