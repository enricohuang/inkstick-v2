<script setup>
import figure1 from '../../../docs/previews/flowchart.png';
import figure2 from '../../../docs/previews/flowchart-retry.png';
</script>

# Flowcharts — Examples and use cases

[Overview](../../flowchart.md) · [Syntax reference](./syntax.md) · **Examples**

- [Sketch a straight-line registration procedure](#register-a-package)
- [Try a barcode scan again if it cannot be read](#retry-an-unreadable-barcode)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Register a package

<<< ../../../examples/flowchart.ink

```sh
node dist/cli.js render examples/flowchart.ink --renderer inkstick --scale 2 --no-metadata -o output/flowchart.png
```

<DiagramFigure :src="figure1"
  alt="A row connects Start, Read the barcode, Write the pickup record, and Stop. The middle arrow has the code received caption."
  caption="Start and Stop are terminators. The two intervening boxes describe process steps." />

Look for the rounded Start and Stop shapes, called **terminators**.
Follow the process boxes in between from left to right.
`diagram flowchart` selects this diagram family, and
`left to right direction` places the sequence across the page.
The line `-> code received;` labels the arrow between the two steps.

## Retry an unreadable barcode

When the barcode can be unreadable, add a decision between scanning and
recording. In the JSON below, find the `Check` ID and its two outgoing
edges. One goes back to Scan to retry, and the other goes to Record.

<<< ../../../examples/flowchart.json

```sh
node dist/cli.js render examples/flowchart.json --renderer inkstick --scale 2 --no-metadata -o output/flowchart-retry.png
```

<DiagramFigure :src="figure2" :width="625"
  alt="Parcel arrives then enters a slanted Read the barcode shape. At Barcode readable, retry loops back to reading while readable continues to recording and Parcel registered."
  caption="Follow the retry arrow back to the scan. The readable branch goes through recording to the final terminator." />

Match `kind: "input-output"` to the slanted scan box and `decision` to
the diamond. Each condition comes from a `guard` field on an arrow.
Follow **retry** back to the scan or **readable** to the recording step
and the final terminator.

For a workflow with synchronization bars, see
[Activity diagrams](../../activity.md#join-parallel-parcel-checks).
[Workflow loops](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-loops.md)
