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
