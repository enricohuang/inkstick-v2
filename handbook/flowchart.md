<script setup>
import figure1 from '../docs/previews/flowchart.png';
import figure2 from '../docs/previews/flowchart-retry.png';
</script>

# Flowcharts

Use a flowchart for a process with familiar input, processing, decision, and terminal shapes. Start with a linear package registration, then show how to rescan an unreadable barcode.

## Register a package

Run the commands from the [built checkout](./quickstart.md).

<<< ../examples/flowchart.ink

```sh
node dist/cli.js render examples/flowchart.ink --renderer inkstick --scale 2 --no-metadata -o output/flowchart.png
```

<DiagramFigure :src="figure1"
  alt="A row connects Start, Read the barcode, Write the pickup record, and Stop. The middle arrow has the code received caption."
  caption="Start and Stop are terminators. The two intervening boxes describe process steps." />

`diagram flowchart` selects Flowchart interpretation for this compact
action syntax. `left to right direction` controls placement. The action
rows become process boxes. `-> code received;` gives the outgoing link a
caption, which appears between the two steps.

## Retry an unreadable barcode

The JSON version chooses a dedicated input/output shape and names the two branches explicitly.

<<< ../examples/flowchart.json

```sh
node dist/cli.js render examples/flowchart.json --renderer inkstick --scale 2 --no-metadata -o output/flowchart-retry.png
```

<DiagramFigure :src="figure2" :width="625"
  alt="Parcel arrives then enters a slanted Read the barcode shape. At Barcode readable, retry loops back to reading while readable continues to recording and Parcel registered."
  caption="Follow the retry arrow back to the scan. The readable branch goes through recording to the final terminator." />

`kind: "input-output"` gives the scan its slanted shape. The
`decision` node uses a diamond. Both `control-flow` edges from Check
refer to the IDs of their destination nodes, and `guard` labels each
condition. The retry edge points back to Scan to form the loop. The
readable edge reaches Record and then the last terminator.
[Workflow loops](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-loops.md)
