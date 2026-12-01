# Author State and Timing views

## States and ownership

Use a State's declared alias in transitions. An owned substate can use
its qualified path. Regions own their behavioral vertices. A visual
frame can collect display elements and keep its own caption. A JSON or
Map panel remains a passive part of the drawing.

```sh
node dist/cli.js compile examples/state-frame-source.ink
npm run examples -- state-default-font-size
```

[State Regions](state-regions.md) · [State stencils](state-display-stencils.md)

## Transition views

Place a caption after an arrow and use a supported State option to render
it as a measured label node. `[H]` and `[H*]` select shallow and deep
History. Supply the containing State path when the owner needs to be
explicit. For SCXML, choose between the passive diagram profile and the
supported executable StateMachine subset.

```sh
node dist/cli.js compile examples/source-orthogonal-state-history.ink
node examples/state-scxml.mjs
```

[History endpoints](state-history-endpoints.md) · [Transition adornments](state-transition-adornments.md) · [SCXML profiles](statechart-export.md)

## Timing signals and annotations

Give each track a stable alias. Choose categorical values for states
and numeric values for numeric tracks. A calendar cursor selects the
time of a change. The selected locale and zone govern its ruler labels.
Highlights, notes and interval paint keep their own captions and times.

```sh
node dist/cli.js compile examples/timing-categorical.ink
npm run examples -- timing-calendar timing-note-source-classes timing-signal-css
```

[Timing ruler](timing-ruler.md) · [Signal paint](timing-signal-paint.md) · [Timing notes](timing-note-styles.md) ·
[PlantUML State](https://plantuml.com/state-diagram) · [PlantUML Timing](https://plantuml.com/timing-diagram) · [UML 2.5.1 StateMachines, §14](https://www.omg.org/spec/UML/2.5.1)
