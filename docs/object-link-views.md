# Inspect Object link views

`relationshipViewKind(edge)` returns the kind used to draw a
relationship. A Link with a `linkNotation` uses that view and a plain
Link uses the Association view. The edge keeps its `kind: "link"`
and its original endpoint identities. Other relationships use their
own kind.

`navigationDirections` lists the canonical values `none`,
`source`, `target` and `both` for an edge's navigation. Source and
target address the model ends when your layout draws leftwards or
upwards.

```sh
node examples/object-link-view.mjs
node examples/object-link-view.mjs --svg > archive-link.svg
```

[Object link inspection example](../examples/object-link-view.mjs) · [OMG UML 2.5.1 §11.8.1.1, Association](https://www.omg.org/spec/UML/2.5.1/PDF)
