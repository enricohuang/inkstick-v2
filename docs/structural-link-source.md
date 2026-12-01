# Author compact structural links

## Captions and direction

Put an endpoint role or multiplicity in quotes beside its node. Use a
colon after the target for the relationship caption. A separate `<` or
`>` in the caption can add a reading triangle. The triangle belongs to
the label. Arrow heads still determine the relationship's direction.

```sh
node dist/cli.js compile examples/relationship-paired-ends.ink
npm run examples -- relationship-reading
```

[Relationship end captions](relationship-ends.md) · [Visibility marks](relationship-label-visibility.md)

## Link appearance

Add a named link style next to the completed endpoints and before the
caption. The style can change shaft and label paint while leaving the
underlying relationship intact. Place `note on link` after the
relationship it annotates.

```sh
node dist/cli.js compile examples/graph-relationship-classes.ink
npm run examples -- source-relationship-notes
```

[Graph notes](graph-notes.md) · [Style resolution](style-resolution.md)

## Owned endpoints

An owned port uses `owner.port` in the canonical model. An address can
refer to an actual UML Port or a visual boundary anchor. A display alias,
paint selector or stereotype changes presentation while retaining the
port's address. [Boundary ports](boundary-ports.md)

```sh
node dist/cli.js compile examples/port-metadata.ink
node dist/cli.js compile examples/port-stereotype-styles.ink
```

A Class `implements` clause selects its supplier using the declared path.
An Interface supplier can produce an InterfaceRealization. Mixed source
also admits separate drawing connections to compatible port addresses and
opaque stencils. [Classifier clauses](classifier-clauses.md)

[PlantUML Class relationships](https://plantuml.com/class-diagram) · [PlantUML Deployment ports](https://plantuml.com/deployment-diagram) · [UML 2.5.1 §§7.7, 9.2, 11.3 and 11.5](https://www.omg.org/spec/UML/2.5.1)
