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
