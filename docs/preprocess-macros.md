# Expand legacy text macros

Define a one-row macro with `!define NAME(PARAMETERS) TEXT`. Its parameters
are unique names, and its body is authored diagram text. Call it with
parentheses on a row by itself or inside another statement.

```sh
npm run build
node dist/cli.js preprocess examples/preprocess-legacy-macros.ink
node dist/cli.js compile examples/preprocess-legacy-macros.ink
```

A one-row macro continues preprocessing the text after its call. When a
macro generates multiple rows, those rows replace the remainder of the
caller line. Inkstick reports `preprocess-inline-macro-tail` if the
discarded remainder contains text.

Macro parameters take the same unquoted source arguments as
`!unquoted procedure`. The body stays authored display text, including
when it starts with a directive spelling. Use `!undef NAME` to remove a
macro.

[PlantUML Preprocessing, Migration notes](https://plantuml.com/preprocessing)

## Define a multiline macro

Use `!definelong NAME(PARAMETERS)` followed by its source body and
`!enddefinelong`. The reader also accepts `!enddefine` and
`!end definelong` as closing markers. A zero-argument declaration may
omit parentheses, and its call still uses `NAME()`.

Bodies can run preprocessing directives such as `!if` and `!include`.
The parameter list can use trailing defaults and keyword arguments.
Like other macros, a multiline expansion replaces the remaining text on
an inline caller row and warns when that text is present.

```sh
node dist/cli.js preprocess examples/preprocess-long-macros.ink
node dist/cli.js compile examples/preprocess-long-macros.ink
```

[PlantUML Preprocessing, Migration notes](https://plantuml.com/preprocessing)
