# Author Sequence views

Start with [compact Sequence messages](sequence-message-source.md) for
participant names, arrows, caption placement, and numbering.

## Lifelines and executions

Use compact lifecycle commands to place creation, activation and
destruction along a participant's lifeline. A created participant's
first heading is measured at its receiving event. Execution bars use
their own style and remain attached to their measured occurrence span.

```sh
npm run examples -- sequence-created-aliases sequence-execution-source sequence-lifetime-prefixes
```

Drawing-only lifecycle and execution policies are available in canonical
Sequence views. Typed Interaction export applies its own ownership
and event requirements. [Drawing XMI](drawing-xmi.md) · [Native Sequence views](native-sequence-views.txt)

## Frames and groups

Use `alt` or another supported Combined Fragment opener for Interaction
operands. A `group` can also carry a display caption and a secondary
bracketed caption. The frame body, tab, and heading have independent
presentation fields. Opt into a parallel frame row with `&`.

```sh
npm run examples -- sequence-group-labels sequence-frame-paint-source sequence-parallel-frame-source
```

[Parallel frames](sequence-parallel-frames.md) · [Frame typography](sequence-frame-typography.md)

## Sequence notes

Place notes beside a message or span participants with a supported
anchor. A side note uses the measured caption and the available side
clearance. Parallel rows keep their source placement and owners.

```sh
npm run examples -- sequence-side-note-source sequence-parallel-note-source
```

[Sequence note appearance](sequence-note-appearance.md)

## Boxes and pages

Open a participant enclosure with `box` and close it with `end box`.
Use `newpage` to introduce another logical Sequence view. The renderer
measures each selected page, with Sequence page tokens in supported
annotations and the active participant identities retained.

```sh
npm run examples -- sequence-box-source
node dist/cli.js render examples/sequence-page-templates.ink --page 2 -o output/handoff-page-two.svg
```

[Participant boxes](sequence-boxes.md) · [Logical pages](export-sizing.md#sequence-page-breaks) ·
[PlantUML Sequence syntax](https://plantuml.com/sequence-diagram) ·
[UML 2.5.1 §§17.3, 17.5 and 17.6](https://www.omg.org/spec/UML/2.5.1)
