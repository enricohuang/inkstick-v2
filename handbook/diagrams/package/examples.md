<script setup>
import imports from '../../../docs/previews/package-imports.png';
import figure1 from '../../../docs/previews/package.png';
</script>

# Package diagrams — Examples and use cases

[Overview](../../package.md) · [Syntax reference](./syntax.md) · **Examples**

- [Find a declaration inside nested packages](#nest-packages-and-cross-a-boundary)
- [Show an import and a merge](#show-an-import-and-a-merge)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Nest packages and cross a boundary

<<< ../../../examples/package.ink

```sh
node dist/cli.js render examples/package.ink --renderer inkstick --scale 2 --no-metadata -o output/package.png
```

<DiagramFigure :src="figure1" :width="440"
  alt="A tabbed Library frame contains a Shelf frame with Book and Reader. A dependency from Catalog crosses the package frames to Book."
  caption="Read the tabbed frames as scopes. Catalog has a dependency on the Book inside Shelf." />

Start at the outer Library frame. Inside it, find Shelf and then Book.
`package Shelf { ... }` groups the declarations inside the braces.
Inkstick records the nearest container as `parent`. Read the compiled path
`Library`, `Shelf`, `Book` from the outermost group to the declaration.
That sequence of names is Book's **qualified name**.

Next follow the dashed arrow from Catalog. A **dependency** says Catalog
uses or relies on Book. Read `Catalog ..> Book` from the user to the thing
it relies on. The arrow crosses both package boundaries. The Reader arrow
stays inside Shelf. When two declarations share a short name, a qualified
name can tell you which group to look in.
[Compact names and ownership](https://github.com/enricohuang/inkstick-v2/blob/main/docs/source-names.md) ·
[OMG UML 2.5.1 Chapter 12](https://www.omg.org/spec/UML/2.5.1/PDF)

## Show an import and a merge

Library needs names from Types and merges definitions from Catalog. Use two edges so each relationship keeps its own meaning.

<<< ../../../examples/package-imports.json

```sh
node dist/cli.js render examples/package-imports.json --renderer inkstick --scale 2 --no-metadata -o output/package-imports.png
```

<DiagramFigure :src="imports" :width="595"
  alt="Three package frames. A dashed import arrow labeled shared types goes from Library to Types. A dashed merge arrow goes from Library to Catalog."
  caption="Start at Library. Follow each arrow to the package named by its target." />

The `import` edge makes the imported names usable in the importing
namespace under UML's import rules. The `merge` edge identifies the
package whose definitions are to be combined into the receiving package.
Here **shared types** is the extra caption beneath the import mark.
Compare the two arrow labels with the `kind` fields in the source.
The [native example](https://github.com/enricohuang/inkstick-v2/blob/main/examples/semantic/parcel-package-merge.mjs)
computes selected characteristics of a merged property.
[OMG UML 2.5.1 §§12.2–12.3](https://www.omg.org/spec/UML/2.5.1/PDF)
