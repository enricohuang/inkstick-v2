# Follow Sequence participant headers

Enable `!pragma svgInteractive true` in source or
`exportOptions.svg.interactive` in JSON and builder options. Open the
rendered SVG as a document, or embed it inline in a scrolling page.

```sh
npm run build
node dist/cli.js render examples/svg-sequence-follow.ink -o output/parcel-follow.svg
```

Click the arrow beside the participant headers and scroll down. The
initial headings follow at the top of the visible area. Use Tab and
Enter or Space to toggle the arrow. Escape clears it while focused.

Each logical page uses the headers drawn at its own start. Participants
created later retain their measured positions in the interaction. The
floating row uses the same headings, glyphs, and fonts as the static
scene. PNG and print show the original interaction.

From a checkout, run `npm run check:svg-browser` after building to
check both renderers in local Chrome. Set `INKSTICK_BROWSER` to the
executable name or path to use Chromium.

[PlantUML Interactive SVG, On Sequence diagrams](https://plantuml.com/svg#interactive-svg)
[SVG 2 §8, Coordinate Systems, Transformations and Units](https://www.w3.org/TR/SVG2/coords.html)
