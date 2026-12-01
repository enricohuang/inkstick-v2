# Sequence note appearance

Run `npm run examples -- sequence-note-appearance` to render a two-page
interaction with a hexagonal receipt note and a rectangular confirmation.

Set `style` on a Sequence note to choose its fill, outline or typography.
A reusable rule with `target: 'note'` can select `noteShape` or a hidden
`styleClass` from the note's `styleClasses` list. Inline fields take
precedence individually. The receipt example takes its font from the
rule and its ink color from the note. Its style class stays out of the
displayed caption.

Use the same options in `note('Locker', 'Receipt ready', options)` on
a Sequence builder. A side note reserves the measured width of its
chosen face. The selected face and alignment carry onto logical pages.

[Runnable Sequence example](../examples/sequence-note-appearance.json) · [PlantUML Sequence, Changing notes shape](https://plantuml.com/sequence-diagram)

In compact source, write `note` for a folded corner, `hnote` for a
hexagon, or `rnote` for a rectangle. After the participant list, place an
optional `<<style>>`, whole-note link and background color in that order.
The colon starts an inline caption. A block body ends with `end note`
or the matching shape keyword. Scope `note` rules to `sequenceDiagram`
and nest `.receipt` inside the role to select `<<receipt>>` notes. Flat
`skinparam NoteBackgroundColor` and note font parameters provide
document-wide defaults. Run `npm run examples -- sequence-note-style-source`.

[Runnable compact example](../examples/sequence-note-style-source.ink) · [PlantUML Style, user-defined selectors](https://plantuml.com/style-evolution) · [PlantUML Skinparam, typography](https://plantuml.com/skinparam)

## Notes on a parallel row

Set `parallel: true` on a note in JSON or in the Sequence builder to
tie it to the preceding view row. If the note would cover a message
shaft or created participant, the renderer moves the measured box
below the obstruction. A dotted leader retains the shared row anchor.
Use `aligned` for consecutive notes with matching top edges.

Run `npm run examples -- sequence-parallel-notes` to see a note that
fits beside an arrow and a relocated note with a leader.
[Dispatch notes example](../examples/sequence-parallel-notes.json) · [PlantUML Sequence diagrams](https://plantuml.com/sequence-diagram)

In compact source, add `&` before `note`, `rnote` or `hnote`. Inline
and block captions both use the measured parallel row. The slash
qualifier applies to top-aligned notes, so choose either `/` or `&`
for a given note.

Run `npm run examples -- sequence-parallel-note-source` for both forms.
[Compact dispatch receipt](../examples/sequence-parallel-note-source.ink)
