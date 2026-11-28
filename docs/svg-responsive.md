# Export an SVG that fits its container

Set `exportOptions.svg.dimensionStyle` to `false` in canonical JSON or
builder options. The SVG root retains its measured `viewBox` and lets the
container choose its size. The ordinary export sets fixed root dimensions.

```sh
npm run build
node dist/cli.js render examples/svg-responsive.json -o output/packing.svg
node dist/cli.js render examples/svg-responsive.json -o output/packing.png
```

The example keeps a measured width and density for PNG and print export.
The responsive SVG stores the physical pixel dimensions in
`data-export-width` and `data-export-height`. Inkstick uses those values
for PNG conversion and for the nested viewport inside physical page tiles.
Logical Sequence pages use their own measured dimensions.

[W3C SVG 2 §5.1.4, The svg element](https://www.w3.org/TR/SVG2/struct.html#SVGElement)
[W3C SVG 2 §8.6, The viewBox attribute](https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute)
[PlantUML SVG, svgDimensionStyle](https://plantuml.com/svg)
