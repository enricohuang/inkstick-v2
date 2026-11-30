# Compact circle paints

A `circle` style sets the paint for the compact symbols in its
diagram scope. Use `start`, `end` and `stop` to select individual
roles. A role can also appear inside a `circle` block.

| Role | State | Classic Activity | Compact Activity |
| --- | --- | --- | --- |
| `circle` | Initial and final | Initial and final | Initial, final, flow final and connector |
| `start` | Initial | Initial | Initial |
| `end` | Final | Final | Flow final |
| `stop` | Inactive | Inactive | Activity final |

Use `BackgroundColor`, `LineColor`, `LineThickness` and a numeric
`LineStyle` such as `4-2`. The line and fill use independent
channels. A final ring keeps its center disc. A flow final keeps
its solid cross, including when the outer ring has zero thickness.
A later rule can reset a dash pattern with `LineStyle solid`.

Run `npm run examples -- source-compact-circle-paints`.
[Return inspection State example](../examples/source-compact-circle-paints.ink) · [PlantUML style properties](https://plantuml.com/style-evolution#faebbd3c7bf835b5) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8) · [OMG UML 2.5.1 §15.3.4.2, Control Nodes](https://www.omg.org/spec/UML/2.5.1/PDF)

See [bar paint](legacy-activity-source.md#bar-paint) for CSS roles on fork, join and synchronization bars.

## State History

Use `history` inside the stylesheet to paint the shallow History
circle and measure its `H` with `FontName`, `FontSize`, `FontColor`
or `FontStyle`. The native `history*` spelling also selects the
shallow mark in PlantUML 1.2026.8. To style the deep mark separately,
use canonical node and header rules with `kind: 'deep-history'`.
For a shared stylesheet in PlantUML 1.2026.8, declare the named
pseudostate with `state Shallow <<history>>`.

Global font defaults reach both History glyphs. State box fonts
apply to their own labels. The circle keeps its fixed outline;
larger lettering reserves additional layout space. History
transitions still attach to the circle.

Run `npm run examples -- source-history-glyph-paints`.
[Receipt inspection History](../examples/source-history-glyph-paints.ink) · [PlantUML State diagrams](https://plantuml.com/state-diagram) · [OMG UML 2.5.1 §14.2.4.6, Pseudostates](https://www.omg.org/spec/UML/2.5.1/PDF)

## Compact symbol shadows

Set `style.shadow` to a finite nonnegative distance on a compact
symbol. Zero clears an inherited shadow. The offset is capped at
half the measured owner's shorter side. A hollow shape casts its
outline, and a filled shape casts its silhouette. The exported
viewport accounts for the shadow while connector routes still
meet the original symbol.

Run `npm run examples -- compact-symbol-shadows`.
[Receipt inspection shadows](../examples/compact-symbol-shadows.json) · [SVG 2 §13, Painting](https://www.w3.org/TR/SVG2/painting.html)

In compact source, set `Shadowing` on a `circle`, terminal, History
or bar role. The role selects the same symbols as its paint properties.
Use a nonnegative decimal such as `5.5`, or `0` to clear a previous
style. The PlantUML 1.2026.8 compatibility reader normalizes numeric
text to digits and decimal points. For example, `-4px` becomes `4`
and reports a located warning. An invalid value gives a syntax
error when its rule wins on a present symbol. A later valid
rule can supersede it, leaving a warning at the original property.

Run `npm run examples -- source-compact-symbol-shadows`.
[Receipt handoff stylesheet](../examples/source-compact-symbol-shadows.ink) · [PlantUML Style, Additional visuals and effects](https://plantuml.com/style) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)
