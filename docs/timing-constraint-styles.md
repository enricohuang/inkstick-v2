# Timing constraint paint

Set `style` on a Timing constraint to configure the interval stroke,
arrowhead and caption. The builder accepts the style after the two
authored points and caption. A range on one track uses two guides and
open ends. A constraint across tracks joins the two occurrences.

Use `hidden: true` to retain the caption and occurrences while hiding
the guide and connector paint.

```sh
npm run examples -- timing-constraint-styles
```

[Dispatch receipt limits example](../examples/timing-constraint-styles.json) · [OMG UML 2.5.1 §8.6.2, DurationConstraint, and §17.11.1.1, Timing diagram nodes and paths](https://www.omg.org/spec/UML/2.5.1/PDF)
