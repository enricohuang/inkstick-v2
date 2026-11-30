# Compact workflow loops

Use a `while` loop in Activity or Flowchart source when a predicate
chooses whether to enter the body. Supply optional captions on the
true branch and the exit. Without captions, the canonical guards
remain `true` and `false` and the drawing omits those words.

```plantuml
start
while (More packages?) is (continue)
  :Scan the next package;
endwhile (batch complete)
:Close the batch;
stop
```

The body returns to the same decision. `break` leaves the nearest
enclosing loop. When a break and the ordinary exit continue together,
the drawing gives them a shared continuation. A label at the end of
the body can name the return position. The canonical workflow still
connects real vertices.

Run `npm run examples -- source-while-review` for a
[while loop with an early exit](../examples/source-while-review.ink).

[PlantUML Activity, While loop](https://plantuml.com/activity-diagram-beta#while-loop) ·
[OMG UML 2.5.1 §§15.3.3.5–15.3.3.6](https://www.omg.org/spec/UML/2.5.1/PDF)
