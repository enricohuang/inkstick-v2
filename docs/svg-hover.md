# Give SVG paths a hover color

Set `skinparam pathHoverColor green` in source or set
`exportOptions.svg.hoverColor` in canonical JSON or builder options.
Open the SVG and move the pointer over a stroked path. Paths in a
keyboard-focused link receive the same feedback.

```sh
npm run build
node dist/cli.js render examples/svg-hover.ink -o output/dispatch-hover.svg
```

Each measured page carries its own color rule. Geometry and static
stroke paint are the same when the pointer is elsewhere, during PNG
export, and in print. Use the SVG document or embed it inline to use
its pointer and keyboard feedback.

The final unqualified source declaration determines the color. Source
accepts CSS color names and hexadecimal values. Unrecognized values
use white and warn at the original token. A stereotype-qualified value
leaves the global color in place.

[PlantUML SVG, pathHoverColor](https://plantuml.com/svg)
[Selectors Level 4 §§9.1 and 9.4](https://www.w3.org/TR/selectors-4/#useraction-pseudos)
