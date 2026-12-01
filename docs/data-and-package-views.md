# Draw data panels and Packages

## Data panels and Map rows

Use `json` to display an ordered JSON document inside a diagram. The
display keeps duplicate keys and the exact authored number spelling.
Use `map` for keyed display rows such as `priority => high`. A Map
relationship can address a supported row selector. A JSON annotation or
relationship addresses its displayed node.

```sh
node dist/cli.js compile examples/class-json-source.ink
npm run examples -- object-map-source
```

[JSON display data](json-data.md) · [Object links](object-link-views.md)

## Visibility and ownership

Select a Package stencil with `skinparam packageStyle` or an admitted
shape label. A frame can be hidden while its ownership and child
identities stay available. Use `hide` or `remove` for individual views.
Both commands preserve the compiled source selector and its order.

```sh
npm run examples -- source-package-frame-suppression graph-element-source
```

[Package stencils](package-stencil-views.md) · [Compact reader selection](compact-reader-selection.md) ·
[PlantUML Class](https://plantuml.com/class-diagram) · [PlantUML Object](https://plantuml.com/object-diagram)
