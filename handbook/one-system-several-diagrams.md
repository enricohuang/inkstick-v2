<script setup>
import goals from '../docs/previews/use-case.png';
import workflow from '../docs/previews/activity.png';
import door from '../docs/previews/state-locker-door.png';
import messages from '../docs/previews/sequence-parcel-pickup.png';
</script>

# One system, several diagrams

A recipient scans a pickup code at a parcel locker. The locker checks the
code, opens a compartment if it is approved, or asks for a new code if it
has expired. Choose a view by deciding what you want to learn about that
story. Each figure opens at full size when you select it.

For a quick guide to picking a view, see the [diagram tour](./diagram-tour.md).

## What can the recipient do?

Start with a **Use Case diagram** for the recipient's goals. Find the
Recipient outside the Parcel locker rectangle. Their line leads to
Collect parcel inside the boundary. The two dashed lines show how code
verification and a request for help relate to collection.

<DiagramFigure :src="goals" :width="340"
  alt="The recipient is outside the parcel locker boundary and connects to Collect parcel. Verify pickup code and Request help sit inside the boundary."
  caption="The oval at the end of the recipient’s line names their goal." />

[See the Use Case source and render command](./diagrams/use-case/examples.md#show-the-recipient-s-goals).

## What work happens before the door opens?

Follow an **Activity diagram** from the filled dot to the question
“Pickup code valid?” The **yes** branch leads to Open the locker. The
**no** branch asks for another code. Follow either branch to see where
the attempt gets recorded.

<DiagramFigure :src="workflow" :width="400"
  alt="The workflow checks the pickup code, then opens the locker for yes or asks for another code for no. Both branches lead to recording the attempt."
  caption="The code check comes before opening the locker. Both paths continue to Record the attempt." />

[See the Activity source and render command](./diagrams/activity/examples.md#choose-one-path-at-a-decision).

## What condition is the locker in while it waits?

Look at the **State diagram** for the door. From the filled dot, the
first arrow enters Locked. The arrow to Door open is labeled
`scan [code active] / unlock`. Read it as “when a scan happens and the
code is active, unlock the door and enter Door open.” A closing event
returns the locker to Locked.

<DiagramFigure :src="door" :width="380"
  alt="Locked and Door open are connected by a guarded scan transition and a closing transition back to Locked."
  caption="Locked is the condition while the door waits for a scan with an active code." />

[See the State source and render command](./diagrams/state/examples.md#open-and-close-a-locker-door).

## Who checks the code, and what do they send?

Read down the **Sequence diagram**. The scan goes to the locker terminal,
which asks the pickup service to verify the code. The pickup service
asks the register for the parcel and status. After those shared messages,
the frame groups the replies for approved and expired codes.

<DiagramFigure :src="messages" :width="560"
  alt="Four lifelines show the scan, verification request, and register lookup above the approved and expired-code paths."
  caption="The terminal sends Verify code to the pickup service. The following arrows show who supplies the result and who acts on it." />

[See the Sequence source and render command](./diagrams/sequence/examples.md#model-a-parcel-pickup).

## Try choosing a view

1. You want to show the extra step a recipient follows when their code fails.
2. You want to show the condition the door returns to when it closes.

::: details Check your answers
1. Begin with **Activity**. Follow the **no** branch from the code check
   to Ask for another code.
2. Begin with **State**. Follow the **close door** arrow from Door open
   to Locked.
:::

Next, see [how source turns into a drawing](./concepts.md) and try changing
what a diagram says.
