# Export an SVG that fits its container

Set `exportOptions.svg.dimensionStyle` to `false` in canonical JSON or
builder options. The SVG root retains its measured `viewBox` and lets the
container choose its size. The ordinary export sets fixed root dimensions.

```sh
npm run build
node dist/cli.js render examples/svg-responsive.json -o output/packing.svg
node dist/cli.js render examples/svg-responsive.json -o output/packing.png
```

PlantUML-compatible source uses `skinparam svgDimensionStyle false`.
The last unqualified declaration on the current diagram wins. The
setting is also accepted as `dimensionStyle` inside a multiline
`skinparam svg` block. Values are case insensitive. Unknown values use
the fixed-dimension default and produce a warning at the value token.

```sh
node dist/cli.js render examples/svg-responsive.ink -o output/packing-source.svg
```

The example keeps a measured width and density for PNG and print export.
The responsive SVG stores the physical pixel dimensions in
`data-export-width` and `data-export-height`. Inkstick uses those values
for PNG conversion and for the nested viewport inside physical page tiles.
Logical Sequence pages use their own measured dimensions.

[W3C SVG 2 §5.1.4, The svg element](https://www.w3.org/TR/SVG2/struct.html#SVGElement)
[W3C SVG 2 §8.6, The viewBox attribute](https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute)
[PlantUML SVG, svgDimensionStyle](https://plantuml.com/svg)
[PlantUML Skinparam, Skinparam command](https://plantuml.com/skinparam)
