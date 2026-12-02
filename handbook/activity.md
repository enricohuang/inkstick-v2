<script setup>
import decision from '../docs/previews/activity.png';
import parallel from '../docs/previews/activity-fork.png';
</script>

# Activity diagrams

What work follows a valid or invalid pickup code? An Activity diagram
connects **actions**, the steps people or systems perform. Follow the
arrows to see which path a case takes and where paths meet again.

**Overview** · [Syntax reference](./diagrams/activity/syntax.md) · [Examples and use cases](./diagrams/activity/examples.md)

## Choose one path at a decision

Start at the filled dot and follow the arrow to the question.
The outgoing arrows carry **guards**, which say when a path applies.
Follow **yes** to open the locker or **no** to ask for another code.
The paths meet at a small diamond before **Record the attempt**.
That second diamond is a **merge**. Either alternative can continue.

<DiagramFigure :src="decision" :width="470"
  alt="An initial dot leads to a decision. Yes opens the locker and no asks for another code. Both paths merge before recording the attempt."
  caption="Choose one outgoing arrow at the decision. Follow it to the merge and the next action." />

[Run the code check](./diagrams/activity/examples.md#choose-one-path-at-a-decision).

### Try adding one action to the successful branch

[Add a light to the successful pickup path](./diagrams/activity/examples.md#try-adding-one-action-to-the-successful-branch).

## Join parallel parcel checks

The first bar is a **fork**, which starts both checks. The second is a
**join**, where the continuing flows meet before releasing the shipment.
Here both checks need to finish. Compare that with either alternative
reaching the merge in the pickup example.

<DiagramFigure :src="parallel" :width="570"
  alt="A fork starts counting parcels and reviewing receipts. Both branches reach a join before release."
  caption="The bars show parallel work. The second bar joins the two checks before release." />

[Run the parallel checks](./diagrams/activity/examples.md#join-parallel-parcel-checks).
To show which condition the locker stays in between events, use
[State](./state.md). To show who sends each message during a pickup,
use [Sequence](./sequence.md#model-a-parcel-pickup).
[OMG UML 2.5.1 §§15.3.3.3–15.3.3.5](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

Can the shipment be released when the parcels are counted but the receipts are still being reviewed?

::: details Read the answer
Trace both paths into the join bar. Release the shipment follows that bar and waits for both checks. At the merge diamond in the pickup example, either alternative can continue.
:::
