# Actor silhouettes

Set `style.actorStyle` on an Actor node or an `actor` participant.
`stickman` is the standard UML presentation. `awesome` draws a bust and
`hollow` draws a full-body outline. The measured caption, attachment
points and UML Actor identity stay the same. A Business Actor retains
its diagonal mark and stick figure.

```sh
npm run examples -- actor-silhouettes sequence-actor-silhouette
```

Use a `node` or `participant` style rule for shared settings. A
canonical `element` rule also reaches Actors. Apply a node's or
participant's inline style for an individual choice. `actorStyles`
and `ActorStyle` expose the valid values to JavaScript and TypeScript.

[Tool library Use Case](../examples/actor-silhouettes.json) · [Tool desk Sequence](../examples/sequence-actor-silhouette.json) · [OMG UML 2.5.1 §18.1.4 and Figure 18.6](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Change Actor style](https://plantuml.com/use-case-diagram#change-actor-style)

## Select the silhouette in compact source

Use `skinparam actorStyle hollow` or `skinparam actorStyle awesome`
with `actor` declarations. A later setting applies to Actor heads and
footboxes on each logical page. Use `stickman` to restore the default.

```sh
npm run examples -- source-actor-silhouette
```

[Tool check-in and return](../examples/source-actor-silhouette.ink) · [PlantUML Sequence, Change Actor style](https://plantuml.com/sequence-diagram)
