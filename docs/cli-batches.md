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

Render the same selected inputs into a shared directory by passing an
absolute output path. A relative output directory is resolved beside
each source in a batch. A single explicit input resolves it from the
current directory.

```sh
node dist/cli.js render 'examples/association-tether-*.json' \
  --exclude '**/*rank*' --output-dir "$PWD/output/tether-review"
node dist/cli.js render 'examples/association-tether-*.json' \
  --output-dir "$PWD/output/tether-fresh" --skip-fresh
```

Each input has its own validation, source context, format options and
freshness check. A failed source produces a diagnostic and the next
input is still processed. Use `--json` to recover the failing input and
its diagnostics from the error stream.

Use `--jobs N` or `--threads N` to process independent inputs
concurrently. The default is one input at a time. Use a number from 1
to 64 or `auto` to use up to eight available processors. Reports and
artifact writes follow selected input order. If two inputs use the
same artifact filename, the later selected input writes last.

```sh
node dist/cli.js validate 'examples/association-tether-*.json' --jobs 3 --json
```

Use `--check-before-run` to validate every selected source before
creating output files. If any source fails validation, fix the
reported inputs and rerun the command. Use `--stop-on-error` when a
render or validation run should end after its first failed input. This
option processes inputs sequentially.
Successful outputs written earlier in that run remain available.

Use `--report single` for one diagnostic per line, or
`--report verbose` for labeled fields. Choose either a standard
report or `--json` for each invocation.

Use `render --check-syntax` to validate a file selection without
creating images. `render --format preproc`, `render --preproc` and
`render -preproc` run the `preprocess` command on one compact input.

```sh
node dist/cli.js render examples/class.ink --check-syntax --json
node dist/cli.js render examples/source-definition-phases.ink --preproc -o output/expanded.ink
```

[PlantUML Command line, Wildcards and Excluded files](https://plantuml.com/command-line)

## Select the input format

Use `--input-format json` to read a canonical model from a file with
any suffix. Use `--input-format text` to read compact source from a
file with any suffix or from stdin. The default is `auto`. Files
ending in `.json` use JSON, while `.ink`, `.puml` and `.uml` use
compact source. For other names and stdin, the CLI also checks the
first input token. The option applies to every input in a batch.

```sh
node dist/cli.js compile examples/class.ink --input-format text -o output/class.model.json
node dist/cli.js validate - --input-format json --json < output/class.model.json
```

## Use a local JavaScript builder

The [manifest builder](../examples/cli-manifest-module.mjs) exports a
Class diagram as its default value. Pass `--module` to execute a trusted
local JavaScript file. Its default export can be a diagram, a diagram
collection or a builder. Use the flag with `compile`, `validate`,
`render` or `obfuscate`.

```sh
node dist/cli.js compile examples/cli-manifest-module.mjs --module -o output/manifest.json
node dist/cli.js render examples/cli-manifest-module.mjs --module -o output/manifest.svg
```

With `--module`, directory scans select `.js`, `.mjs`, `.cjs` and `.ts`
files. A TypeScript file must be usable by the local Node runtime.

## Progress and statistics

Use `--progress-bar` to see completed attempts and `--duration` for
elapsed milliseconds. `--enable-stats` adds a final text report.
`--stats-format text|json|html|xml` selects a report format, and
`--stats-output PATH` sends the report to its own file. The report
includes selected and completed counts, the inputs in their selected
order, each input's success or failure, and elapsed time.

```sh
mkdir -p output
node dist/cli.js validate 'examples/association-tether-*.json' --jobs 3 \
  --progress-bar --stats-format json --stats-output output/tether-validation.json
```

Preflight records appear if any input fails before rendering. With
`--stop-on-error`, the final report contains only attempted inputs.
Use `--realtime-stats` for JSON lines after completions or
`--loop-stats` for periodic snapshots. Each flag uses the error
stream, leaving drawing and structured report stdout usable.

[PlantUML Command line, Statistics](https://plantuml.com/command-line)

## Stdin transport

Use `render -` for input from a pipe. A row such as `@@@format svg`
chooses the output format before the source is compiled. Use `png`,
`svg`, `atxt`, or `utxt`. The final format row takes precedence
over `--format`. Embedded source metadata still includes the
authored transport row.

```sh
printf '%s\n' '@@@format svg' '@startuml' 'class Parcel' '@enduml' |
  node dist/cli.js render - --metadata > output/parcel.svg
```

Use `--pipe-delimiter TEXT` to separate complete stdout artifacts,
including when the source has several named diagrams. Choose a delimiter
appropriate for the carrier you read. Use `--pipe-no-stderr` to silence
the error stream while retaining the exit code. The legacy spellings
`-pipedelimitor` and `-pipeNoStderr` are equivalent.

[PlantUML Command line, Standard Input & Output](https://plantuml.com/command-line)
