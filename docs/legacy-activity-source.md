# Classic Activity source

Use the classic Activity arrow dialect to connect named actions.
Each line supplies a transition. A leading arrow continues from
the previous receiver. `(*)` as a sender selects the shared initial
vertex. As a receiver it selects the shared final vertex. `(*top)`
is also accepted for the initial vertex.

```plantuml
(*) --> "Locate the shipment" as locate
locate -->[record found] "Review the receipt" as review
review --> (*)
```

Write `"Caption" as alias` to assign an identity independently of its
caption. An action without an alias uses its caption as its source
identity. Bracketed arrow prose becomes an edge label. Use a short
`->` or a named direction such as `-right->` to place the same
directed transition along a different axis.

The dialect defaults to UML 2.5.1. Add `uml 1.4` or `uml 1.5` to select
the registered legacy activity policy explicitly. An explicit
`diagram flowchart` uses Flowchart nodes and the same source syntax.

Run `npm run examples -- source-legacy-workflow`.
[Named shipment workflow](../examples/source-legacy-workflow.ink) · [PlantUML legacy Activity simple actions](https://plantuml.com/activity-diagram-legacy#caf5d1bdc45131ae) · [Arrow labels](https://plantuml.com/activity-diagram-legacy#f04310689c151364) · [Arrow directions](https://plantuml.com/activity-diagram-legacy#4c639519b740f443)

## Literal endpoint names

Aliases can contain Unicode letters and numbers, underscores and dots.
An alias such as `records.archive` is one identity. A canonical-safe
ASCII alias supplies the node ID. Other aliases use an allocated ID
and one `qualifiedName` segment, such as `["审核"]`.

Use quotes for sender captions containing spaces or punctuation.
A dotted name starting with the reserved `note` or `partition` command
can also be written as a quoted sender. The accepted ASCII underscore
alias extension carries a source warning.

Run `npm run examples -- source-legacy-endpoint-names`.
[Bilingual endpoint example](../examples/source-legacy-endpoint-names.ink) · [PlantUML 1.2026.8 source dialect](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)
