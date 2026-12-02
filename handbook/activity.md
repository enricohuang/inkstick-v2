<script setup>
import figure1 from '../docs/previews/activity.png';
import figure2 from '../docs/previews/activity-fork.png';
</script>

# Activity diagrams

Use an Activity diagram to show how actions are connected by flows. A pickup can take one of two paths after a decision. A shipment can also split work into parallel paths that synchronize later.

## Choose one path at a decision

Run the commands from the [built checkout](./quickstart.md).

<<< ../examples/activity-conditional.ink

```sh
node dist/cli.js render examples/activity-conditional.ink --renderer inkstick --scale 2 --no-metadata -o output/activity.png
```

<DiagramFigure :src="figure1" :width="470"
  alt="A filled initial circle leads to a decision asking whether the code is valid. Yes opens the locker and no asks for another code. Both routes converge before recording the attempt."
  caption="The guard on each outgoing route labels the outcome. The routes merge before recording the attempt." />

`start` and `stop` draw the initial and final marks. A line of the
form `:Open the locker;` adds an action. `if` supplies the decision caption,
`then (yes)` and `else (no)` label the outgoing flows, and `endif` ends
the alternatives. In this example both branches continue, so the compiler
adds a merge before the next action.

Read a decision's outgoing guards as alternatives. A merge brings
alternative paths back to a common continuation. Use the next pattern
when the workflow starts both branches.

## Join parallel parcel checks

Count the loaded parcels and review the signed receipts as parallel checks before releasing the shipment.

<<< ../examples/source-workflow-fork.ink

```sh
node dist/cli.js render examples/source-workflow-fork.ink --renderer inkstick --scale 2 --no-metadata -o output/activity-fork.png
```

<DiagramFigure :src="figure2" :width="570"
  alt="A fork bar splits into Count the loaded parcels and Review the signed receipts. Both flows reach a join bar before Release the shipment."
  caption="The first bar starts both checks. The second brings them together before release." />

`fork` starts a parallel region and `fork again` supplies another
outgoing branch from the same node. In this topology, `end fork`
creates the join from the continuing branches. Under UML join
semantics, release depends on both incoming branches. Inkstick draws
the authored flow and its synchronization markers.
[Parallel branches and join specifications](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-parallel-branches.md) ·
[OMG UML 2.5.1 §§15.3.3.3–15.3.3.5](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Activity spelling](https://plantuml.com/activity-diagram-beta)
