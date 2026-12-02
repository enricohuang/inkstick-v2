<script setup>
import nested from '../docs/previews/package.png';
</script>

# Package diagrams

Where is Book defined, and what depends on it from outside? A Package
diagram shows groups of definitions, how they are nested, and the
relationships that reach across them.

**Overview** · [Syntax reference](./diagrams/package/syntax.md) · [Examples and use cases](./diagrams/package/examples.md)

## Nest packages and cross a boundary

Look for tabbed frames. **Library** contains **Shelf**, which contains
**Book** and **Reader**. Now trace the line from **Catalog** to **Book**.
Catalog uses the definition inside Shelf even though it is outside
Library. Reader's line stays inside its own package.

<DiagramFigure :src="nested" :width="440"
  alt="Library contains Shelf, which contains Book and Reader. A dependency arrow crosses both frames from Catalog to Book."
  caption="Read the frames as nested groups and the arrows as relationships across or within those groups." />

Nesting establishes where a definition belongs. Use
[Deployment diagrams](./deployment.md) to show where software runs.
[Run the nested package example](./diagrams/package/examples.md#nest-packages-and-cross-a-boundary)
or [read the import and merge example](./diagrams/package/examples.md#show-an-import-and-a-merge).
[OMG UML 2.5.1 §§12.2–12.3](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

Does Catalog belong to Shelf because its arrow reaches Book?

::: details Read the answer
Catalog sits outside the Library frame. Trace the nested frames to find where Book belongs, then trace the dashed arrow to see which definition Catalog uses.
:::
