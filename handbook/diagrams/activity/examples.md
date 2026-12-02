<script setup>
import handoff from '../../../docs/previews/activity-handoff.png';
import figure1 from '../../../docs/previews/activity.png';
import figure2 from '../../../docs/previews/activity-fork.png';
</script>

# Activity diagrams — Examples and use cases

[Overview](../../activity.md) · [Syntax reference](./syntax.md) · **Examples**

- [Follow the valid and invalid outcomes of a code check](#choose-one-path-at-a-decision)
- [Wait for both checks before releasing a shipment](#join-parallel-parcel-checks)
- [Show a parcel handoff between two teams in swimlanes](#show-a-handoff-between-swimlanes)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Choose one path at a decision

<<< ../../../examples/activity-conditional.ink

```sh
node dist/cli.js render examples/activity-conditional.ink --renderer inkstick --scale 2 --no-metadata -o output/activity.png
```

<DiagramFigure :src="figure1" :width="470"
  alt="A filled initial circle leads to a decision asking whether the code is valid. Yes opens the locker and no asks for another code. Both routes converge before recording the attempt."
  caption="The guard on each outgoing route labels the outcome. The routes merge before recording the attempt." />

Begin at the filled dot, then follow the arrow to the question. Read the
`yes` branch to open the locker or the `no` branch to ask for another code.
Both branches reach the same continuation. The small diamond where they
come together is a **merge** of alternatives.

`start` draws the filled initial dot, and `stop` draws the circled final
dot. `:Open the locker;` adds an action. `if` supplies the decision question.
`then (yes)` and `else (no)` label the outgoing arrows with their
**guards**, the conditions for taking each branch. In this example both
continue after `endif`, so Inkstick adds the merge.

### Try adding one action to the successful branch

```sh
mkdir -p output
cp examples/activity-conditional.ink output/pickup-light.ink
```

Replace `:Open the locker;` with these two actions inside the `yes` branch.

```ink
:Open the locker;
  :Turn on the bay light;
```

```sh
node dist/cli.js render output/pickup-light.ink -o output/pickup-light.svg
```

Follow the `yes` arrow to check that the light comes on after the locker
opens. The `no` branch still asks for another code. Both lead to Record
the attempt.

## Join parallel parcel checks

Count the loaded parcels and review the signed receipts before releasing
the shipment. Both checks must finish, so the diagram uses a pair of bars
to start and reunite the two flows.

<<< ../../../examples/source-workflow-fork.ink

```sh
node dist/cli.js render examples/source-workflow-fork.ink --renderer inkstick --scale 2 --no-metadata -o output/activity-fork.png
```

<DiagramFigure :src="figure2" :width="570"
  alt="A fork bar splits into Count the loaded parcels and Review the signed receipts. Both flows reach a join bar before Release the shipment."
  caption="The first bar starts both checks. The second brings them together before release." />

Read the first bar as a **fork**. `fork` starts the branch group and
`fork again` starts its next branch. Read the second bar as a **join**.
`end fork` joins both continuing branches. In this drawing, Release the
shipment depends on both checks. Compare the two bars with the merge
diamond above, which brings alternatives to a common next action.

Use a [State diagram](../../state.md) to show what condition the locker stays
in between events.
[Parallel branches and join specifications](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-parallel-branches.md) ·
[OMG UML 2.5.1 §§15.3.3.3–15.3.3.5](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Activity spelling](https://plantuml.com/activity-diagram-beta)

## Show a handoff between swimlanes

Depot weighs the parcel and Sorting scans its label. A swimlane makes it clear which team owns each step.

<<< ../../../examples/activity-swimlanes.json

```sh
node dist/cli.js render examples/activity-swimlanes.json --renderer inkstick --scale 2 --no-metadata -o output/activity-handoff.png
```

<DiagramFigure :src="handoff" :width="592"
  alt="Depot and Sorting have separate lanes. The Handoff arrow connects Weigh the parcel in Depot to Scan the label in Sorting."
  caption="Follow the arrow labeled Handoff across the lane boundary to see where responsibility changes." />

Follow **Weigh the parcel** in Depot to **Scan the label** in Sorting.
In source, `weigh.parent` is `depot` and `scan.parent` is `sorting`.
The `swimlanes` array sets the lane order and the edge from `weigh` to
`scan` sets the workflow step. These fields let you adjust placement
and responsibility separately from the flow between actions.
