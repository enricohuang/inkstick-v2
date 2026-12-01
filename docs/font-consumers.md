# Select a compact font role

Each family below accepts a `Color`, `Name`, `Size` or `Style` suffix.
Use a flat `skinparam` declaration or the supported multiline form in
the linked example. The resulting JSON carries ordered `styleRules`.

| Source role | Caption |
| --- | --- |
| `ObjectAttributeFont*` | Ordinary Object headings and slots |
| `ActivityDiamondFont*` | Modern Activity decision and merge predicates |
| `PartitionFont*` | Local workflow container headings |
| `SwimlaneTitleFont*` | Arranged swimlane headings |
| `SequenceStereotypeFont*` | Participant stereotype captions, including footboxes |

For workflow caption rules, use `workflowScope: "partition"` on a local
container and `workflowScope: "lane"` on an arranged lane. A hidden
single-lane heading has no caption to measure. The scoped style preserves
the workflow graph's action IDs, guards and connector ends.

```sh
npm run examples -- workflow-boundary-fonts source-activity-diamond-font
npm run examples -- object-caption-fonts source-sequence-stereotype-fonts
```

[Workflow headings](../examples/workflow-boundary-fonts.ink) · [Decision predicate](../examples/source-activity-diamond-font.ink) · [Object captions](../examples/object-caption-fonts.ink) · [Sequence stereotype captions](../examples/source-sequence-stereotype-fonts.ink)

[PlantUML Skinparam, Font color, name and size](https://plantuml.com/skinparam) · [PlantUML Activity, Swimlanes and Grouping](https://plantuml.com/activity-diagram-beta) · [PlantUML Sequence, Stereotypes and Spots](https://plantuml.com/sequence-diagram)
