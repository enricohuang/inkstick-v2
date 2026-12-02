# Diagram coverage

Choose a diagram by the question it should answer. Start with the
[diagram tour](./diagram-tour.md) for a comparison, or use the tables
below to check supported features and input formats. Each family has a
reading guide, a syntax or JSON reference, and worked examples with a
render command and the result.

## Follow a parcel through the book

A recipient wants to collect a parcel after scanning a code. Start with
the question you want the picture to answer.

| Question | Chapter | Where to start in the picture |
| --- | --- | --- |
| What can the recipient do at the locker? | [Use Case](./use-case.md#show-the-recipient-s-goals) | Follow Recipient's line into the Collect parcel oval. |
| What information does a reservation hold? What does one actual reservation look like? | [Class](./class.md#describe-parcel-reservations) and [Object](./object.md#see-a-reservation-as-a-snapshot) | Read the reservation's fields and end counts, then find named objects and their values. |
| What work follows an approved or expired code? | [Activity](./activity.md#choose-one-path-at-a-decision) | Start at the filled dot and follow one branch. |
| What condition does the locker stay in until the next event? | [State](./state.md#open-and-close-a-locker-door) | Follow the initial dot to Locked, then read the trigger on the arrow out. |
| Who checks the code, and in what order? | [Sequence](./sequence.md#model-a-parcel-pickup) | Read down from the scan until the messages split by outcome. |

To trace numbered connections between named participants, try the
[Communication lookup](./communication.md#show-the-lookup-as-a-connection).
To measure how long a signal stayed in a state, use the ruler in the
[Timing chapter](./timing.md#follow-a-cold-storage-monitor).

For a guided comparison of four views, follow
[One system, several diagrams](./one-system-several-diagrams.md).

## Structure

Use structural diagrams to show what the system contains. Choose a
Package view for named groups, a Component view for software units and
contracts, or a Deployment view for where the units run.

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

Follow steps and conditions in a behavior diagram. Choose an interaction
diagram when the question is about messages, connections, or time.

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
UML edition profiles, and `language` for compact-source vocabulary. Once
you have chosen a family and a syntax, check your file with
`validate FILE --json`.

[Detailed coverage matrix](https://github.com/enricohuang/inkstick-v2/blob/main/docs/coverage.md)
· [Rendered examples](https://github.com/enricohuang/inkstick-v2/blob/main/docs/examples.md)
· [UML edition profiles](https://github.com/enricohuang/inkstick-v2/blob/main/docs/uml-editions.md)

## Troubleshoot an input

Try an incomplete class declaration from the built checkout. The second
line deliberately leaves out the class name.

```sh
printf 'diagram class\nclass\n' | node dist/cli.js validate - --input-format text --json
```

Read the first diagnostic. It reports line 2 and asks for a name. Supply
the name and run the check again.

```sh
printf 'diagram class\nclass Article\n' | node dist/cli.js validate - --input-format text --json
```

This time `ok` is true. For a longer file, use the location and hint to
find the first declaration to inspect.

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
| Caption | The text drawn on a box, arrow, or other mark. |
| Guard | A condition attached to a transition, branch, or interaction operand. |
| Instance | A particular object described by a class. |
| Lifeline | A participant's line down a Sequence diagram, along which events are laid out. |
| Multiplicity | The range of allowable values or related instances at a property or relationship end. |
| Port | A named connection point on the boundary of a box. |
| Renderer | The drawing implementation that measures and draws the model in a chosen style. |
| Transition | A move from one state to another. A trigger can initiate it and a guard can restrict it. |
| UML edition | The specification version that selects available notation and validation rules. |

[Standards and project attribution](https://github.com/enricohuang/inkstick-v2/blob/main/docs/attribution.md) ·
[Third-party notices](https://github.com/enricohuang/inkstick-v2/blob/main/THIRD_PARTY_NOTICES.md)
