# Choose a document export

Export the same diagram to SVG for web use, PDF for print, or the Class
HTML catalog for offline documentation. Compile it to JSON to inspect
the document settings before rendering.

```sh
node dist/cli.js compile examples/export-sizing.ink
node dist/cli.js render examples/document-captions.ink --format pdf -o output/dispatch.pdf
node dist/cli.js render examples/class.ink --format html -o output/dispatch.html
```

The body frame and the page border have separate controls. Title and
other annotations contribute to the measured page. The final fit scale
and DPI determine its physical size. [Document captions](document-captions.md) ·
[Mainframes](mainframes.md) · [Page borders](page-borders.md) · [Export sizing](export-sizing.md)

## SVG controls

Use `exportOptions.svg.title` and `description` for accessible text.
Disable fixed dimensions with `dimensionStyle: false` to size the drawing
from its `viewBox`. Graph focus, sequence links, path hover, and alternate
text measurement each have separate options.

```sh
node dist/cli.js render examples/svg-accessibility.ink -o output/accessible.svg
node dist/cli.js render examples/svg-responsive.ink -o output/responsive.svg
```

[SVG accessibility](svg-accessibility.md) · [Responsive dimensions](svg-responsive.md) ·
[Graph focus](svg-graph-focus.md) · [Sequence link following](svg-sequence-follow.md) ·
[Path hover](svg-hover.md) · [Text measurement samples](svg-text-widths.md)

## Color presentation

The root `colorScheme` selects a light or dark appearance. The optional
SVG color-scheme setting exports both measured scenes for the viewer.
Static outputs use the root appearance. Set `colorMode` to `monochrome`
or `reverse` to change the projection of vector paint.

```sh
node dist/cli.js render examples/responsive-colors.json -o output/appearances.svg
node dist/cli.js render examples/source-color-mode.ink -o output/monochrome.svg
```

[Media Queries Level 5, prefers-color-scheme](https://www.w3.org/TR/mediaqueries-5/#prefers-color-scheme) ·
[Page backgrounds](page-backgrounds.md) · [PlantUML Common Commands](https://plantuml.com/commons)
