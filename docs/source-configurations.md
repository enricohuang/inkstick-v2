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

[PlantUML Command line, Configuration file](https://plantuml.com/command-line)
[PlantUML Preprocessing](https://plantuml.com/preprocessing)
