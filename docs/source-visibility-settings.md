# Compact visibility icon settings

Use `skinparam ClassAttributeIconSize 18` to size member and Graph
caption glyphs together. The final unqualified setting applies to the
diagram. Size zero prints the visibility symbol. A signed, fractional,
quoted or other nonnumeric value selects the default size of 10.

Use `IconPublicColor`, `IconPrivateBackgroundColor`, or the corresponding
setting for another visibility value. A root `visibilityIcon` stylesheet
block accepts `LineColor` and `BackgroundColor`. A nested visibility
selector such as `private` applies its paint to that glyph only.

```sh
npm run examples -- source-visibility-settings
```

[Tool lending source](../examples/member-visibility-source.ink) · [PlantUML Class, Defining visibility](https://plantuml.com/class-diagram) · [PlantUML Style Evolution, Current Working Model](https://plantuml.com/style-evolution)
