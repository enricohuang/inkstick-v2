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
