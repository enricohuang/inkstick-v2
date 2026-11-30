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
