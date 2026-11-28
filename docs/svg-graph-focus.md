# Explore adjacent elements in SVG

Use `!pragma svgInteractive true` in source or set
`exportOptions.svg.interactive` to `true` in JSON or builder options.
Render the example and open the SVG as a document in your browser.

```sh
npm run build
node dist/cli.js render examples/svg-graph-focus.ink -o output/dispatch-focus.svg
```

Click Desk to highlight it and Courier. Click Dispatch to highlight the
contents of the package and their immediate relationships. Click an
active element again, click the background, or press Escape to clear it.
Tab reaches graph elements. Enter and Space toggle the focused element.
Links retain their usual navigation. Use Shift-click on a link inside an
element to toggle that element's focus.

The focus follows the rendered graph. Relationship captions and markers
follow their edge, ports follow their displayed owner, and containers
remain visible around selected children and their immediate neighbors.
PNG and print use the static measured scene. Interactive SVG needs a
browser context that runs its embedded script, such as an SVG document
or inline SVG.

[PlantUML Interactive SVG](https://plantuml.com/svg#interactive-svg)
[WAI-ARIA APG Button Pattern](https://www.w3.org/WAI/ARIA/apg/patterns/button/)
