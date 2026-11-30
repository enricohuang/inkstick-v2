# Graph edge routing

Use `layoutOptions.edgeRouting: "polyline"` for straight runs that can
cross open space diagonally. Geometry uses the same measured nodes as the
ordinary orthogonal drawing. Terminal tangent directions, caption runs,
and relationship-note contacts keep their measured positions. A constrained
run can retain its original corners.

```js
import { diagram, renderSvg } from '@inkstick/core';

const workload = diagram('class', { layoutOptions: { edgeRouting: 'polyline' } })
  .class('Conveyor')
  .class('Intake')
  .class('Dispatch')
  .depend('Conveyor', 'Intake')
  .depend('Conveyor', 'Dispatch');

await renderSvg(workload);
```

Choose `orthogonal` for the default measured right-angle routing.
Run `npm run examples -- polyline-graph-routes` for the
[dispatch fan-out](../examples/polyline-graph-routes.json).
[PlantUML Layout Engines and Options](https://plantuml.com/layout-engines) ·
[Graphviz edge routes](https://graphviz.org/docs/attrs/splines/).

Choose `spline` to round clear corners with tangent quadratic curves.
The layout checks the control triangle against nearby ink and preserves
contact points. Parallel shafts use their own curve clearances.
Run `npm run examples -- spline-graph-routes` for a
[curved dispatch fan-out](../examples/spline-graph-routes.json).

In compact structural source, set `skinparam linetype ortho` for
right-angle runs or `skinparam linetype polyline` for straight segments.
The final unqualified declaration sets the graph option. A multiline root
`skinparam { … }` block also accepts `linetype`. Values such as `spline`
and quoted values select the curved fallback with a diagnostic. Named
skinparam scopes, stereotype qualifiers and CSS declarations have no
routing effect. Sequence, Timing and modern Activity source report the
setting as ineffective.
Run `npm run examples -- source-line-routing` for the
[compact dispatch graph](../examples/source-line-routing.ink).
[PlantUML Layout Engines and Options](https://plantuml.com/layout-engines).

## Share inheritance arrowheads

Set `layoutOptions.groupInheritance` to the minimum number of eligible
relationships at a common classifier end. A value of `1` disables
grouping. The builder method `.groupInheritance()` uses a threshold of
two. Set `inheritanceGrouping: "separate"` on a relationship to draw its
individual head. Decorated ends and tight corridors can keep their
individual receptions.

Grouped relationships retain their semantic endpoints, labels and
separate routes to the shared arrowhead. Hidden shafts can count toward
the threshold. Removed relationships leave the layout entirely.

Run `npm run examples -- inheritance-receptions` for the
[delivery variants](../examples/inheritance-receptions.json).
[PlantUML Class Diagram, Grouping inheritance arrow heads](https://plantuml.com/class-diagram#grouping-inheritance-arrow-heads).

In compact Class and Object source, use a global
`skinparam groupInheritance 2`. Only the final unqualified value applies.
Zero, quoted values and other spellings that are outside the integer range
disable grouping with a warning. A positive integer beyond 2147483647
produces a located error. Other diagram families ignore the option.

Write `Parent <|-- Child` to make the relationship eligible for a common
head. A child-first `Child --|> Parent` keeps its own head. Explicit
`up` or `left` in the shaft reverses the source preference. Both spellings
retain the same child and parent in the canonical model.

Run `npm run examples -- source-inheritance-receptions` for the
[compact delivery contract](../examples/source-inheritance-receptions.ink).
[PlantUML Class Diagram, Grouping inheritance arrow heads](https://plantuml.com/class-diagram#grouping-inheritance-arrow-heads).
