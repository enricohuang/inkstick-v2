# Handwritten drawing preference

Set `exportOptions.handwritten` to `true` in canonical JSON or builder
options for sketch strokes. `false` uses smooth strokes. Omitting the
option uses the defaults of the selected theme. An explicit shape or
relationship `roughness` takes precedence on its own stroke.

The option preserves the selected palette, fonts, fill style, seed and
semantic direction. Both drawing styles use the same measured geometry
as they do with the theme's default strokes. A rendered subdiagram inherits
the parent preference unless it declares its own setting.

```sh
npm run examples -- handwritten-class
```

[Handwritten cargo record](../examples/handwritten-class.json) · [PlantUML handwritten diagram style](https://plantuml.com/handwritten)
