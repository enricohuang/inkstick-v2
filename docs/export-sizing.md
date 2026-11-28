# Export sizing

Add `exportOptions.scale` and `exportOptions.dpi` to canonical JSON or
builder options. A scale is a positive number or an object with a fit
width or height and an optional `maxFactor`. The whole scene uses one
uniform factor. The SDK exposes logical and physical dimensions in the
`export` result, and the PNG raster scale applies afterward.

The compact reader accepts decimal and fractional zoom, width and height
fits, and `max` fits that avoid zoom enlargement. A global
`skinparam dpi 144` sets output density. The default is 96.
[PlantUML Common commands, Zoom or Scale](https://plantuml.com/commons)

```sh
node dist/cli.js compile examples/export-sizing.ink
npm run examples -- export-sizing
```

Both renderers measure the original scene with their bundled font.
Physical sizing changes the SVG viewport and preserves measured paths,
labels and seed behavior. DPI applies after the zoom or fit.
