# Resolve compact source ambiguity

## Reader selection

Use `diagram FAMILY` when closely related source forms can select more
than one family. A structural declaration uses structural name rules.
Classic Activity uses named actions, `(*)` endpoints, and arrow rows.
Modern Activity uses action captions and explicit control blocks.
Compile a source file to inspect the selected family and its IDs.

```sh
node dist/cli.js compile examples/source-legacy-workflow.ink
node dist/cli.js compile examples/source-legacy-endpoint-names.ink
```

An Activity alias with a literal dot identifies one action. A Class path
with an active dot separator identifies a chain of namespace segments.
[Classic Activity source](legacy-activity-source.md) · [Names and ownership](source-names.md)

## Structural operands

Use whitespace and a stable alias to make the boundaries of an arrow
clear. Directions in arrows describe placement. In a declared Class
view, a compact dot can form an association shaft. A leading dash can
instead be part of a classifier identity. The colon that follows a
relationship target introduces its caption. Class member commands and
State body commands also use a colon in their own statements.

```sh
node dist/cli.js compile examples/source-compact-dotted-relationships.ink
node dist/cli.js compile examples/source-leading-dash-names.ink
```

Use `hide` and `remove` to write display selectors. The compiled view rules
retain their order and the selector identity. `hide class fields` selects
a Class compartment. A whole-element rule can select a single alias.

```sh
node dist/cli.js compile examples/graph-element-source.ink
```

[PlantUML Class syntax](https://plantuml.com/class-diagram) · [PlantUML classic Activity syntax](https://plantuml.com/activity-diagram-legacy)
