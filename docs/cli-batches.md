# CLI batches

Use the same validation command for individual inputs and a set of
sources. Quote patterns so Inkstick expands them. A single `*`
matches characters within one path segment, `?` matches one
character, and `**` can span directories.

```sh
node dist/cli.js validate 'examples/association-tether-*.json' --json
node dist/cli.js validate 'examples/association-tether-*.json' -x '**/*rank*' --json
node dist/cli.js validate examples/sequence-note-appearance.json examples/sequence-note-style-source.ink
```

A directory selects its immediate source files. Add `--recursive`
to include subdirectories. Multiple positional inputs retain their
order. Each directory or pattern expands in sorted order, and matching
paths appear once. A batch report includes `file`, `ok` and
`diagnostics` for each selected input. A faulty source sets a nonzero
exit status while later inputs still receive reports.

[PlantUML Command line, Wildcards and Excluded files](https://plantuml.com/command-line)
