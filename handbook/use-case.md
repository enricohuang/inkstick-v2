<script setup>
import goals from '../docs/previews/use-case.png';
</script>

# Use Case diagrams

What can a recipient accomplish at the locker? A **use case** names a
goal or behavior the system offers. A Use Case diagram shows the roles
that take part and the goals inside the system boundary.

**Overview** · [Syntax reference](./diagrams/use-case/syntax.md) · [Examples and use cases](./diagrams/use-case/examples.md)

## Show the recipient’s goals

Start at **Recipient**, the actor outside the rectangle. An **actor** is
a role, such as a customer or another system. Follow the solid line to
**Collect parcel**, an oval inside the Parcel locker boundary. The line
says the recipient participates in that use case.

<DiagramFigure :src="goals" :width="420"
  alt="The Recipient actor connects to Collect parcel inside the Parcel locker boundary. Collect parcel includes Verify pickup code. Request help extends Collect parcel."
  caption="The box sets the subject. The ovals name its use cases, and the actor’s line identifies a role that participates." />

The arrow labeled **include** leads from Collect parcel to Verify pickup
code, behavior used in collection. The **extend** arrow comes from
Request help and points to Collect parcel, the use case it extends.
These arrows describe how behaviors relate. To follow the work in order,
see [Activity](./activity.md) or trace the messages in the
[parcel pickup Sequence](./sequence.md#model-a-parcel-pickup).

[Run the locker example](./diagrams/use-case/examples.md#show-the-recipient-s-goals).
[OMG UML 2.5.1 §§18.1–18.2](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

Does the arrow from Request help to Collect parcel mean that help happens first?

::: details Read the answer
Read the word **extend** beside the dashed arrow. Collect parcel is the goal that can gain extra behavior. The arrow identifies the extended use case. A sequence of events would need a behavioral walkthrough.
:::
