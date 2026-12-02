<script setup>
import figure1 from '../docs/previews/activity.png';
import figure2 from '../docs/previews/activity-fork.png';
</script>

# Activity diagrams

What work happens after a code check passes or fails? An Activity diagram
connects **actions**, the steps of the work, with arrows that show how
the workflow proceeds. Follow one path at a decision first, then look at
two paths that can run in parallel.

## Choose one path at a decision

Run the commands from the [built checkout](./quickstart.md).

<<< ../examples/activity-conditional.ink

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

<<< ../examples/source-workflow-fork.ink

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

Use a [State diagram](./state.md) to show what condition the locker stays
in between events.
[Parallel branches and join specifications](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-parallel-branches.md) ·
[OMG UML 2.5.1 §§15.3.3.3–15.3.3.5](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Activity spelling](https://plantuml.com/activity-diagram-beta)
