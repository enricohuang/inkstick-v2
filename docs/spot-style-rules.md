# Style displayed spots

Set `selector.target` to `spot` to style the circular mark on a
Classifier or Sequence participant. Use `spotLabel` for an exact
displayed character, and use ordinary `id`, `kind`, stereotype or
diagram selectors for the owner.

The rules supply the mark's paint, radius and typography. An
authored spot color supplies the fill over those rules. Inline
`spotStyle` can override individual fields. Radius zero keeps the
letter and suppresses the ring. The selected mark reserves space
inside the heading in both vector renderers.

Call `resolveSpotStyle(diagram, subject, color, inline, label)` to
inspect the effective style. Pass the known owner identity and
displayed label. Canonical captions, participant and classifier IDs,
and relationship ends remain available for interchange.

```sh
npm run examples -- classifier-spot-rules
```

[Receipt spot rules](../examples/classifier-spot-rules.json) · [PlantUML Class, Specific Spot](https://plantuml.com/class-diagram#4b62dd14f1d33739) · [PlantUML Sequence, Stereotypes and Spots](https://plantuml.com/sequence-diagram)
