# Diagram coverage

Choose a diagram by the question it should answer. The examples below are
runnable from a [built checkout](./quickstart.md). Pass the listed file in
`examples/` to `node dist/cli.js render FILE -o output/diagram.svg`.

## Structure

Use structural diagrams to show what exists and how it is related.

| Family | What you can show | Example input |
| --- | --- | --- |
| Class | Classifiers, members, associations, generalization, interfaces | [class.ink](https://github.com/enricohuang/inkstick-v2/blob/main/examples/class.ink) |
| Object | Instances, slot values, and links | [object.ink](https://github.com/enricohuang/inkstick-v2/blob/main/examples/object.ink) |
| Package | Nested scopes, dependencies, imports, and merges | [package.ink](https://github.com/enricohuang/inkstick-v2/blob/main/examples/package.ink) |
| Component | Components, artifacts, and provided and required interfaces | [component-interfaces.json](https://github.com/enricohuang/inkstick-v2/blob/main/examples/component-interfaces.json) |
| Composite Structure | Structured classifiers, parts, ports, and delegation | [composite-ports.json](https://github.com/enricohuang/inkstick-v2/blob/main/examples/composite-ports.json) |
| Deployment | Devices, execution environments, nested artifacts, and communication paths | [deployment.json](https://github.com/enricohuang/inkstick-v2/blob/main/examples/deployment.json) |
| Profile | Stereotype definitions, metaclass references, and Extension roles | [profile.json](https://github.com/enricohuang/inkstick-v2/blob/main/examples/profile.json) |

<img class="handbook-diagram" src="../docs/previews/component-interfaces.png" alt="Payment gateway provides Approval API and Checkout requires Currency rates, shown with ball and socket symbols" width="504" height="236">

## Behavior and interactions

Use behavior diagrams for actions and states. Use interaction diagrams for
messages, collaborating participants, and time.

| Family | What you can show | Example input |
| --- | --- | --- |
| Use Case | Actors, goals, system boundaries, Include, and Extend | [use-case.ink](https://github.com/enricohuang/inkstick-v2/blob/main/examples/use-case.ink) |
| Activity | Actions, guards, decision and merge, fork and join, and lanes | [activity-conditional.ink](https://github.com/enricohuang/inkstick-v2/blob/main/examples/activity-conditional.ink) |
| State | States, nested states and regions, pseudostates, and transition captions | [state.ink](https://github.com/enricohuang/inkstick-v2/blob/main/examples/state.ink) |
| Sequence | Lifelines, messages and replies, activations, combined fragments, and reference frames | [Parcel pickup tutorial](./sequence.md) |
| Communication | Links among collaborators and messages with numbered sequence expressions | [communication.json](https://github.com/enricohuang/inkstick-v2/blob/main/examples/communication.json) |
| Interaction Overview | Interaction uses linked by guarded control flows | [interaction-overview.json](https://github.com/enricohuang/inkstick-v2/blob/main/examples/interaction-overview.json) |
| Timing | Categorical, binary, analog, and periodic tracks, timed messages, and duration constraints | [timing.json](https://github.com/enricohuang/inkstick-v2/blob/main/examples/timing.json) |
| Flowchart | Process steps, decisions, input/output nodes, and guarded branches | [flowchart.ink](https://github.com/enricohuang/inkstick-v2/blob/main/examples/flowchart.ink) |

<img class="handbook-diagram" src="../docs/previews/timing.png" alt="The call button and elevator change states on a shared ruler, with an arrival deadline of ten seconds" width="690" height="457">

## Check a feature

The supported notation depends on the family, input dialect, and UML edition.
Inkstick implements documented subsets of UML drawing and compact
PlantUML-compatible notation. The native resource API covers selected UML
modeling rules, and interchange support depends on the format and profile.

```sh
node dist/cli.js types --json
node dist/cli.js versions --json
node dist/cli.js language --json
```

Use `types` for model families and graph node and edge kinds, `versions` for
UML edition profiles, and `language` for compact-source vocabulary. Check a
particular file with `validate FILE --json`.

[Detailed coverage matrix](https://github.com/enricohuang/inkstick-v2/blob/main/docs/coverage.md)
· [Rendered examples](https://github.com/enricohuang/inkstick-v2/blob/main/docs/examples.md)
· [UML edition profiles](https://github.com/enricohuang/inkstick-v2/blob/main/docs/uml-editions.md)
