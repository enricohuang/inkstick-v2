# Names and ownership in compact source

The source compiler keeps a node's ID, qualified name and display caption
independent. Relationships use the canonical ID. Lookup utilities accept
the authored path, represented as an array in JSON.

## Identities and aliases

Use `class "Manifest desk" as Harbor.Receiving.Manifest` to give a
classifier a display caption and a qualified identity. Use the alias in
relationships. Two declarations can share a caption and have distinct
identities. The source reader preserves literal backslashes in a quoted
name. Caption escapes are decoded for display. Quote punctuation-bearing
references when they could be interpreted as arrow marks or tags.

```sh
node dist/cli.js compile examples/source-qualified-classifiers.ink
```

## Rooted and relative paths

Inside a scope, the compiler tries names in context. A leading active
separator starts the lookup at the diagram root. In the following
example, `Receiving.Queue` and `.Dispatch.Queue` select two separate
nodes even though both scopes contain an alias `Queue`.

```sh
node dist/cli.js compile examples/source-qualified-namespace-references.ink
```

## Separators and compact labels

Use `set separator` or `set namespaceSeparator` to change the delimiter
for subsequent source statements. Use `none` to keep punctuation literal.
For a doubled-colon Class path, write `::Harbor::Dispatch` to start at
the root. Use a quoted whole path for a Description boundary anchor
with the same separator. A compact namespace caption can join segments
using the last enabled separator while keeping every original node and
qualified path in the model.

```sh
node dist/cli.js compile examples/source-configured-namespace-separators.ink
node dist/cli.js compile examples/source-namespace-compaction-pragma.ink
```

## Package and note ownership

Use an opening brace and a closing brace on separate lines for a
namespace body. An empty structural scope retains its container intent
in JSON. Quote the whole doubled-colon path in a multiline note when
the colons belong to the owner name. In the boundary example, the
relationship and the note resolve to the same station port. The port is
a drawing anchor, and the note has its own attachment.

```sh
node dist/cli.js compile examples/qualified-boundary-anchors.ink
```

[PlantUML Class syntax](https://plantuml.com/class-diagram) · [UML 2.5.1, §7.4](https://www.omg.org/spec/UML/2.5.1)
