<script setup>
import figure1 from '../docs/previews/package.png';
</script>

# Package diagrams

Use a Package diagram to show groups of declarations and dependencies between them. In this library, Book and Reader live in Shelf, which is nested inside Library. Catalog refers to Book from outside.

## Nest packages and cross a boundary

Run the command from the [built checkout](./quickstart.md).

<<< ../examples/package.ink

```sh
node dist/cli.js render examples/package.ink --renderer inkstick --scale 2 --no-metadata -o output/package.png
```

<DiagramFigure :src="figure1" :width="440"
  alt="A tabbed Library frame contains a Shelf frame with Book and Reader. A dependency from Catalog crosses the package frames to Book."
  caption="Read the tabbed frames as scopes. Catalog has a dependency on the Book inside Shelf." />

`diagram package` selects the Package family for these shared Class and
Package declarations. Braces nest a declaration inside its containing
package. Inkstick draws packages as tabbed frames and records each immediate
container as the child's `parent`. Book's compiled qualified path has three
segments: `Library`, `Shelf`, and `Book`.

The dashed `..>` arrow points from a dependent element to its supplier.
`Reader ..> Book` stays within Shelf, while `Catalog ..> Book` crosses
the frames. Use unique short IDs or qualified names to make a reference
clear when the same name occurs in more than one scope. Package import and
merge are distinct relationship kinds with their own meanings.
[Compact names and ownership](https://github.com/enricohuang/inkstick-v2/blob/main/docs/source-names.md) ·
[OMG UML 2.5.1 Chapter 12](https://www.omg.org/spec/UML/2.5.1/PDF)
