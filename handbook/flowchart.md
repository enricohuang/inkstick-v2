<script setup>
import registration from '../docs/previews/flowchart.png';
import retry from '../docs/previews/flowchart-retry.png';
</script>

# Flowcharts

How does a parcel go from arrival to registration? A **flowchart**
shows the steps, decisions and paths in a procedure. Inkstick supports
flowcharts alongside its UML views.

**Overview** · [Syntax reference](./diagrams/flowchart/syntax.md) · [Examples and use cases](./diagrams/flowchart/examples.md)

## Register a package

Find the rounded **Start** shape and follow the arrows through the
two process steps. The label **code received** tells you what passes
between the steps. The rounded **Stop** is the end of the procedure.
The shapes at those ends are called **terminators**.

<DiagramFigure :src="registration"
  alt="Start, Read the barcode, Write the pickup record, and Stop form a row. The middle connection is labeled code received."
  caption="Start at the first terminator, follow the process boxes, and finish at Stop." />

[Run the registration example](./diagrams/flowchart/examples.md#register-a-package).

## Retry an unreadable barcode

Find the diamond **Barcode readable?** and read the labels where its
two arrows leave. **retry** points back to the scan. **readable** points
toward recording and the finish. The drawn paths show when to repeat
the scan and when to continue.

<DiagramFigure :src="retry" :width="625"
  alt="Parcel arrives and reaches a scan, then a Barcode readable decision. A retry arrow returns to the scan. The readable path reaches Parcel registered."
  caption="The decision label asks a question. Each outgoing arrow tells you when to follow that path." />

[Run the barcode retry example](./diagrams/flowchart/examples.md#retry-an-unreadable-barcode).
Use [Activity](./activity.md#join-parallel-parcel-checks) when the
workflow needs UML fork and join notation.

## Check your reading

If the first barcode scan fails, where does the procedure resume?

::: details Read the answer
Trace **retry** from the decision diamond back to **Read the barcode**. The parcel is already in the procedure. Only the **readable** branch leads to recording the pickup.
:::
