# Package diagrams — Syntax

[Overview](../../package.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text for nested package declarations and dependencies. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/package.ink

```sh
node dist/cli.js compile examples/package.ink
```

In the compiled model, Shelf has `parent: "Library"` and Book has
`parent: "Shelf"`. [Run the nested example](./examples.md#nest-packages-and-cross-a-boundary).

## Declare a scope and name its members

Put declarations between the braces of `package Library { ... }`.
A nested package introduces another scope. Associate a visible caption
with an alias when they differ. The qualified name of Book traces three
scopes in order, Library, Shelf, and Book. Resolve duplicate short names
with the documented qualifiers and namespace separators.
[Names and ownership in compact source](https://github.com/enricohuang/inkstick-v2/blob/main/docs/source-names.md#rooted-and-relative-paths)

## Show dependencies, imports and merges

| Task | Form | Read the relationship from |
| --- | --- | --- |
| Show an element using another | `Catalog ..> Book` in compact text | The dependent declaration to the one it uses. |
| Show a package import | An edge with `kind: "import"` in JSON | The importing package to the imported package. |
| Show a package merge | An edge with `kind: "merge"` in JSON | The receiving package to the package being merged in. |

JSON edges reference existing node IDs in `from` and `to`. The
[import and merge drawing](./examples.md#show-an-import-and-a-merge)
shows both kinds together. To inspect how the native API projects
selected properties during a merge, see the
[native package merge example](https://github.com/enricohuang/inkstick-v2/blob/main/examples/semantic/parcel-package-merge.mjs).

[OMG UML 2.5.1 §§12.2–12.3](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML package syntax](https://plantuml.com/class-diagram)
