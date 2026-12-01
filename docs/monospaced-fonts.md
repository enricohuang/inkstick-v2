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

In compact source, `skinparam DefaultMonospacedFontName diagram` sets the
same preference for the entire diagram. You can also put `FontName`
inside a multiline `skinparam defaultMonospaced` block. The final global
value applies to earlier captions too. `DefaultFontName` still supplies
the ordinary text face.

A missing source family records a portable alias to the bundled diagram
face and emits a located warning. Supply a captured family through
`options.fonts` to bind the requested name. An empty quoted value selects
the same bundled fallback. Qualified settings and CSS variants have a
located no-effect diagnostic.

```sh
npm run examples -- source-monospaced-face
```

[Runnable Sequence example](../examples/source-monospaced-face.ink) · [PlantUML Skinparam, Nested and Font color, name and size](https://plantuml.com/skinparam)
