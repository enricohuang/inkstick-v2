# Diagram coverage

Choose a diagram by the question it should answer. Each chapter shows the
source, a reproduction command, and the rendered result. The starter input
column identifies the examples' authoring format.

## Structure

Use structural diagrams to show what exists and how it is related.

| Chapter | What you can show | Starter input |
| --- | --- | --- |
| [Class](./class.md) | Classifiers, members, associations, generalization, interfaces | Compact text |
| [Object](./object.md) | Instances, slot values, and links | Compact text |
| [Package](./package.md) | Nested scopes, dependencies, imports, and merges | Compact text |
| [Component](./component.md) | Components, artifacts, and provided and required interfaces | Compact text |
| [Composite Structure](./composite-structure.md) | Structured classifiers, parts, ports, and delegation | JSON |
| [Deployment](./deployment.md) | Devices, execution environments, nested artifacts, and communication paths | Compact text |
| [Profile](./profile.md) | Stereotype definitions, metaclass references, and Extension roles | JSON |

## Behavior and interactions

Use behavior diagrams for actions and states. Use interaction diagrams for
messages, collaborating participants, and time.

| Chapter | What you can show | Starter input |
| --- | --- | --- |
| [Use Case](./use-case.md) | Actors, goals, system boundaries, Include, and Extend | Compact text |
| [Activity](./activity.md) | Actions, guards, decision and merge, fork and join, and lanes | Compact text |
| [State](./state.md) | States, nested states and regions, pseudostates, and transition captions | Compact text |
| [Flowchart](./flowchart.md) | Process steps, decisions, input/output nodes, and guarded branches | Compact text |
| [Sequence](./sequence.md) | Lifelines, messages and replies, activations, combined fragments, and reference frames | Compact text |
| [Communication](./communication.md) | Links among collaborators and messages with numbered sequence expressions | JSON |
| [Interaction Overview](./interaction-overview.md) | Interaction uses linked by guarded control flows | JSON |
| [Timing](./timing.md) | Categorical, binary, analog, and periodic tracks, timed messages, and duration constraints | Compact text |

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

## Troubleshoot an input

- If a declaration fails to parse, run `validate FILE --json` and start
  with the reported source location and hint. Check quoted labels and
  matching block delimiters before running it again.
- If a text file selects a different diagram family than you expected,
  inspect the compiled `type`. Use a supported `diagram FAMILY`
  directive for source with ambiguous syntax.
- If a relationship points to the wrong element, check the aliases or
  JSON IDs at each end before applying a layout direction. For an owned
  port, check the owner and port IDs separately.
- If the result looks cramped or cropped, open the SVG directly and check
  the export bounds. Use the sizing controls for a target viewport or a
  page grid. [Export sizing](https://github.com/enricohuang/inkstick-v2/blob/main/docs/export-sizing.md)

## Glossary

| Term | Meaning in this book |
| --- | --- |
| Alias | A short reference name used in source even when the displayed caption is longer. |
| Canonical model | The normalized, versioned JSON representation consumed by the renderer. |
| Guard | A condition attached to a transition, branch, or interaction operand. |
| Lifeline | A participant's line down a Sequence diagram, along which events are laid out. |
| Multiplicity | The range of allowable values or related instances at a property or relationship end. |
| Renderer | The drawing implementation that measures and draws the model in a chosen style. |
| UML edition | The specification version that selects available notation and validation rules. |

[Standards and project attribution](https://github.com/enricohuang/inkstick-v2/blob/main/docs/attribution.md) ·
[Third-party notices](https://github.com/enricohuang/inkstick-v2/blob/main/THIRD_PARTY_NOTICES.md)
