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

Use `!option handwritten true` or `!option handwritten false` in
compact source. Active directives are applied in preprocessing order.
The last directive in an envelope controls its drawing. Directives
inside a body, include or callable leave no caption row and keep
their written source locations.

```sh
npm run examples -- source-handwritten-class
inkstick compile examples/source-handwritten-class.ink
```

[Compact seal record](../examples/source-handwritten-class.ink)


An unqualified `skinparam handwritten` adds one migration notice to the
document. A diagnostic points to each legacy declaration. Qualified uses
have a located no-effect warning. Use `!option handwritten` to choose the
drawing preference.

```sh
npm run examples -- source-handwritten-notice
```

[Runnable migration example](../examples/source-handwritten-notice.ink)
