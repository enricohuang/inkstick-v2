# Selecting the face for monospaced spans

Set `monospacedFont` on a canonical `TextStyle` to choose the family for
Creole spans wrapped in paired double quotes (`""Cargo17""`). You can
use the bundled `mono` or `diagram` family, a captured font, or a declared
`fontAliases` entry. Without a selection, the span uses the bundled
fixed-width face.

The surrounding text keeps its own `font` setting. Both renderers measure
and draw the spans using the resolved family, including captions in table
cells. Explicit inline `<font:…>` spans keep their selected
font. Fenced code uses the bundled fixed-width face.

```sh
npm run examples -- canonical-monospaced-face
```

[Runnable dispatch example](../examples/canonical-monospaced-face.json) · [PlantUML Creole, Emphasized text](https://plantuml.com/creole)
