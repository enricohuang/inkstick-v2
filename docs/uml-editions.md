# UML editions

The drawing model's `version: 1` is its storage format. Use
`umlVersion` to select an exact supported UML edition. The omitted
edition defaults to 2.5.1. SDK callers can use `supportedUmlVersions`,
`umlProfiles` and `getUmlBackend` to inspect the available notation
and validation capabilities.

```sh
node examples/uml-editions.mjs
node examples/uml-editions.mjs --svg > legacy-allocation.svg
```

UML 1.4 and 1.5 permit disjoint multiplicity ranges. For example,
`0..1,3..5` includes 1 and 3 and leaves a gap at 2. The SDK's
`parseMultiplicity` keeps exact decimal bounds and
`multiplicityContains` tests membership. UML 2 uses one interval.
See UML 1.5 §3.44 and UML 2.5.1 §7.5.4.
[OMG UML 1.5](https://www.omg.org/spec/UML/1.5/PDF) · [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

Legacy Sequence authoring supports basic messages. Combined fragments,
found and lost message occurrences, and ports require a supported UML 2
edition. An explicit edition remains in the canonical model and in each
independent document-set entry.
