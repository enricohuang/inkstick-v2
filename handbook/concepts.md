# Core concepts

## Source and canonical model

Compact text, versioned JSON, and JavaScript builders are three ways to author
the same drawing model. Choose text for messages and short declarations, JSON
for generated or stored data, and the builder for composition in JavaScript.
The CLI compiles text to JSON so you can inspect choices such as participant
order, relation kinds, or the selected diagram family.
[Diagram JSON Schema](https://github.com/enricohuang/inkstick-v2/blob/main/schema/diagram-v1.json)

A Class or Object model gives each node an ID. Related nodes refer to those IDs.
The label is what a reader sees. Use an alias when the displayed caption changes
or includes spaces. Sequence models have ordered participants and events.
Timing models place changes on tracks with a shared time scale.

## Model semantics and layout

A relationship kind and its endpoints express meaning. For Generalization,
`from` is the specific class and `to` is the general class. A layout direction
or rank preference can move the classes without reversing their roles. Inkstick
measures captions, places elements, and picks arrowheads from the model.

The theme supplies base colors and other appearance defaults. The renderer
selects the drawing style and bundled font. The seed makes sketch strokes
repeatable for the same input and rendering options. See
[rendering and exports](./exports.md) for commands.

## Schema version and UML edition

`version: 1` identifies the drawing JSON format. `umlVersion` selects a UML
edition, defaulting to 2.5.1. Edition selection affects notation and validation.
For example, legacy Sequence supports basic messages, while combined fragments
require a supported UML 2 edition. Run `node dist/cli.js versions --json` for
the edition profiles. [UML edition notes](https://github.com/enricohuang/inkstick-v2/blob/main/docs/uml-editions.md)

## Drawing and native modeling

A drawing model describes an individual view. Native modeling uses separate
identity-based resources for UML elements, such as classifiers, properties,
associations, and stereotype applications. Selected views can be projected
from those resources. Use the drawing API to illustrate a system and the
native resource API when you need to query or edit shared model identities.
[Native resource guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md)
· [Metamodel guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/metamodel.md)
