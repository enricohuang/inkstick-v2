<script setup>
import figure1 from '../docs/previews/package.png';
</script>

# Package diagrams

Where would you look for the Book declaration, and who uses it from
outside? A Package diagram shows named groups and the relationships
across them. Think of a package as a frame around a set of definitions.

## Nest packages and cross a boundary

Run the command from the [built checkout](./quickstart.md).

<<< ../examples/package.ink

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
