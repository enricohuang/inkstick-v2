# Source escapes and row breaks

`%dollar()` and `%percent()` generate literal sigils. Use them when a
diagram should show a variable or function spelling. Generated text
keeps its source location and is emitted once. For example,
`%percent()upper(Pending)` displays `%upper(Pending)`.

`%breakline()` emits a physical line break for the diagram reader. It
can separate two full source statements on the same authored line.
Diagnostics on either resulting row still refer to the original file
and column.
[PlantUML Preprocessing, Escape function](https://plantuml.com/preprocessing) · [PlantUML Newline migration](https://plantuml.com/newline)

The [template handoff](../examples/preprocess-escaped-lines.ink) shows an
escaped template name beside its resolved value. The authored line with
two messages expands to two actual diagram statements.

```sh
node dist/cli.js preprocess examples/preprocess-escaped-lines.ink
npm run examples -- preprocess-escaped-lines
```

## Display rows in Sequence captions

`%n()` and `%newline()` insert a display row while the surrounding
message, participant caption or guard stays in the same diagram statement.
`%backslash()` writes a literal backslash. For example, an authored
`%backslash()n` displays the two characters `\n`. The preprocessor
retains the individual scalar values for expressions. The diagram reader
converts them into canonical caption text where it reads the caption.
[PlantUML Newline migration](https://plantuml.com/newline) · [PlantUML Sequence](https://plantuml.com/sequence-diagram)

The [dock confirmation](../examples/sequence-display-rows.ink) uses
display rows in a participant, message, interaction guard and reference.

```sh
npm run examples -- sequence-display-rows
```

## Horizontal tabs

`%tab()` or `\t` inserts a horizontal tab in an ordinary caption.
`%backslash()t` has the same meaning in this scope. Canonical text
retains the tab character. The renderer moves the next run to the
next eight-space stop, using the active font at its measured size.
Each display row begins a new set of stops.
[PlantUML Newline migration](https://plantuml.com/newline)

The [seal metadata](../examples/sequence-tabular-caption.ink) places
several short captions on one message row. The last message combines a
tab with inline emphasis.

```sh
npm run examples -- sequence-tabular-caption
```

## Document caption alignment

Use `%left_align()` or `%right_align()` inside an inline document
caption to break the row and align the whole caption. The last control
sets the alignment. Legacy `\l` and `\r` have the same effect.
Inside a header or footer, the command prefix still positions its box.
For example, `left header Stock%right_align()Check` places the header
on the left and right-aligns its rows.

The corresponding JSON uses `titleStyle.text.alignment` for the title
and `textAlignment` on the other document text blocks.
[PlantUML Newline migration](https://plantuml.com/newline) · [PlantUML Common commands](https://plantuml.com/commons)

The [outbound inventory](../examples/document-caption-alignment.ink)
shows different box positions and row alignments on the same sheet.

```sh
npm run examples -- document-caption-alignment
```

## Sequence caption alignment

Participant and actor captions and message labels also accept inline
`%left_align()` and `%right_align()`. The last control sets
`style.text.alignment` in the canonical model. Each caption aligns
within its measured text area. Lifeline positions, arrow direction
and message endpoints remain independent of the text alignment.
[PlantUML Newline migration](https://plantuml.com/newline) · [PlantUML Sequence](https://plantuml.com/sequence-diagram)

The [handoff queue](../examples/sequence-caption-alignment.ink) aligns
short continuation lines in both directions.

```sh
npm run examples -- sequence-caption-alignment
```

## Combined fragment guards

Inline alignment also applies to `alt`, `opt` and other operand guards.
The guard's canonical `style.text.alignment` selects the caption edge,
and its measured rows determine where a lifeline dash can resume.
Each operand can choose its own alignment. Inline reference captions
and page-break titles interpret these controls as display row breaks.
[PlantUML Newline migration](https://plantuml.com/newline) · [PlantUML Sequence grouping](https://plantuml.com/sequence-diagram#grouping-message)

The [transfer intake](../examples/sequence-guard-alignment.ink) shows
left- and right-aligned branches in the same combined fragment.

```sh
npm run examples -- sequence-guard-alignment
```

## Multiline document text

In multiline titles, headers, footers and captions, display controls
also apply across the physical rows. The last text alignment applies
to the complete block.

Multiline legends preserve legacy backslash spellings as text and use
`%n()` for a display row. Fenced code keeps indentation relative to the
surrounding source block. In those fences `%n()` displays a return
symbol and the other controls use readable backslash spellings.
[PlantUML Common commands](https://plantuml.com/commons) · [PlantUML Creole](https://plantuml.com/creole)

The [shipping register](../examples/document-caption-bodies.ink)
includes a multiline title, literal legend text and an indented code
sample.

```sh
npm run examples -- document-caption-bodies
```
