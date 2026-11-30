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
