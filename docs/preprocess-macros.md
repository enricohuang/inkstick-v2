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
