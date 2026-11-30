# Sequence participant boxes

A `boxes` entry groups existing Sequence participant IDs. Give it a
nonempty `participants` array and optionally a caption and style.
Membership is independent of the lifeline declarations. Every ID in
a box is a reference to one existing participant.

Two boxes can have disjoint memberships or one box can contain all
the participants of the other. Boxes with the same members use their
array order to break the nesting tie. A partial overlap and a repeated
ID report the authored box path.

```sh
node examples/sequence-box-membership.mjs
```

[Parcel scope membership example](../examples/sequence-box-membership.mjs) · [PlantUML Sequence, Participants encompass](https://plantuml.com/sequence-diagram) · [OMG UML 2.5.1 §17.3.4.1, Lifeline](https://www.omg.org/spec/UML/2.5.1/PDF)
