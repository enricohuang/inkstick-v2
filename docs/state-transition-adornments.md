# State transition adornments

A State transition can set `sourceDecoration` and
`targetDecoration` to `"circle"` or `"circled-cross"`.
These marks keep the State endpoints and the ordinary arrow.
The renderer reserves room for each mark on the endpoint run.
Set `style.headColor: "none"` to hide the marks and arrowhead.

```js
import { diagram, renderSvg } from '@inkstick/core';

const review = diagram('state')
  .state('Ready')
  .state('Checking')
  .connect('Ready', 'Checking', 'transition', {
    trigger: 'review',
    sourceDecoration: 'circled-cross',
    targetDecoration: 'circle',
  });

await renderSvg(review);
```

Run `npm run examples -- canonical-state-transition-adornments`
for the [review example](../examples/canonical-state-transition-adornments.json).
[PlantUML State, Change head or tail of arrow line](https://plantuml.com/state-diagram) ·
[OMG UML 2.5.1 §14.2.4.8](https://www.omg.org/spec/UML/2.5.1/PDF)
