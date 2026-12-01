# Apply source configuration fragments

Supply ordered `{ id, source }` fragments through the SDK's
`preprocess.configurations` option for rendering or `configurations`
option on the text compiler. Each compiled diagram gets its configuration
program before its own body. Fragments can provide defaults, callables,
styles, and diagram text. Earlier fragments can supply state to later ones.

```sh
npm run build
node examples/source-configurations.mjs
```

The example sets a default operation, defines a reusable message in a
second fragment, and invokes it from the diagram. Its canonical JSON
contains ordinary Sequence events. The event origin still points to the
physical fragment. The relative resource base for configuration rows is
the root diagram's directory. Included modules use their own directories.

Configuration fragments share the input and instruction limits with the
diagram. Supply at most 1000 fragments and at most 200,000 characters in
each fragment. Identical snapshots with the same ID can repeat. Distinct
text needs distinct IDs so source excerpts and diagnostics stay stable.

Each fragment's physical comments end with that fragment. Decoded rows
join the diagram's logical source stream, so a conditional, JSON literal
or line continuation can cross fragment boundaries. `preprocessText`
returns that stream's physical source locations and logs.

[PlantUML Command line, Configuration File](https://plantuml.com/command-line)
[PlantUML Preprocessing](https://plantuml.com/preprocessing)

## Supply complete envelopes

```sh
node examples/source-configured-envelopes.mjs
```

The compiler inserts configuration rows after each original UML or
definition opening marker before selecting documents. A configuration can
close an unfinished envelope or supply replacement named envelopes.
Each selected envelope has independent variables and callables. Commands
outside selected envelopes have no preprocessing effects. Use
`compileDocumentSet` or `parseDocumentSet` when a configuration supplies
several documents.

The example supplies a Class summary and a Sequence handoff from two
named configuration envelopes. For each output, source metadata retains
the original authored diagram. Expanded source includes the selected
configuration rows. Keep the configuration files to regenerate the model
from original source. Source diagnostics point to the physical file that
contains the instruction.

[PlantUML Sources, File naming and embedded diagrams](https://plantuml.com/sources)

## Use local files from the CLI

```sh
node dist/cli.js compile examples/configured-source/dispatch.ink \
  --config examples/configured-source/defaults.cfg
node dist/cli.js render examples/configured-source/dispatch.ink \
  --config examples/configured-source/panels.cfg --output-dir output/dispatch
```

The first command sets a message and page paint from a configuration
fragment. The second renders `dispatch-summary.svg` and
`dispatch-handoff.svg` from two configured envelopes. Repeat `--config PATH`
to replay files in order. `-config PATH` also works. File paths resolve
from the current working directory. Relative imports in the loaded files
resolve from the diagram's directory.

Use `-I PATH`, `-IPATH` or `--include PATH` to prepend local source
fragments before `--config` files. Quote star patterns to keep shell
expansion out of the selection. A single `*` stays within a path segment,
`**` can span directories, and `?` is literal in preinclude operands.
Matches sort within each operand. Different operands can replay an
overlapping file. A pattern can match zero files in an existing directory.

```sh
node dist/cli.js compile examples/configured-source/dispatch.ink \
  --include 'examples/configured-source/preinclude/*.cfg' \
  --config examples/configured-source/defaults.cfg
```

The example's preinclude fragments set the message to “Scanned at the
loading desk” before the configuration adds the page background.
[PlantUML Command line, Input & preprocessing](https://plantuml.com/command-line)

Use `-DNAME=VALUE` to set an initial variable. Use `-PKEY=VALUE` for
a pragma and `-SKEY=VALUE` for a locked skin setting. Initial variables
are available to the included files. The CLI applies pragma and skin
defaults after configurations, in the order each key first appeared.
A later value for the same key wins. Each named diagram starts with
the same input defaults.

```sh
node dist/cli.js compile examples/configured-source/dispatch.ink \
  -D'$status=Received' -SbackgroundColor='#fff8ed'
```

The SDK exposes these phases in `textCapabilities.sourceDefaults`.
MCP reports the same source entry through `inkstick_notations`.

`preprocess --json` shows emitted rows and source logs. `validate --json`
reports the physical configuration file and line for errors. Use
`--skip-fresh` to reuse an image when its effective configured model and
render settings still match.

## Supply configuration snapshots to MCP

```sh
node examples/source-configurations-mcp.mjs > output/configured-handoff.svg
```

Pass ordered `{ id, source }` records in `preprocess.configurations` to
`inkstick_validate`, `inkstick_render`, and `inkstick_check_freshness`.
The example supplies the named envelopes from the CLI example and renders
`HANDOFF`. Use `preprocess.modules` for referenced source files when the
configuration includes modules. Use the same snapshots when checking
the freshness of an image stamped by `render --skip-fresh` or the SDK.
