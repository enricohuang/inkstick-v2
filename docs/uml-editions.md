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

## Legacy State and ActivityGraphs

```sh
node examples/legacy-behavior.mjs --svg > legacy-activity.svg
```

Legacy State machines use composite substates for concurrency. Fork and
join branches must use distinct regions under one concurrent State.
The selected legacy topology checks include defaults, pseudostates
and final states.

Legacy activity nodes represent ActionStates or other state-machine
vertices. A legacy fork has a common subsequent join, and its branch
paths remain separate until that join. A legacy Activity fork may carry
a branch guard. State-machine synchronization segments use the State
rules. These checks do not evaluate guard text.

See UML 1.4 and 1.5 §§2.12–2.13 and UML 2.5.1 §14.5.11.8.
[OMG UML 1.4](https://www.omg.org/spec/UML/1.4/PDF) · [OMG UML 1.5](https://www.omg.org/spec/UML/1.5/PDF) · [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

## Legacy deployment, implementation and residence

```sh
node examples/legacy-implementation.mjs
node examples/legacy-implementation.mjs --svg > legacy-deployment.svg
```

Under UML 1.4 and 1.5, a Component deploys to a Node, an Artifact
implements a Component, and a resident has a separate visibility role
on its Component. Builder methods `deploy`, `implementArtifact` and
`reside` author these bindings explicitly. Nesting in a legacy builder
adds the applicable hidden relationship. The model preserves that
relationship if you edit its visual parent. Editing canonical JSON
`parent` alone changes placement.

Under UML 2, an Artifact deploys to a Node and can manifest a
PackageableElement. Use an explicit binding. UML 1.x residence
visibility is separate from namespace visibility.

See UML 1.4 and 1.5 §§2.5.2.2, 2.5.2.12, 2.5.2.18, 2.5.2.29 and
§§3.97.2–3.98.2, and UML 2.5.1 §§19.2–19.3, 19.5.4 and 19.5.9.
[OMG UML 1.4](https://www.omg.org/spec/UML/1.4/PDF) · [OMG UML 1.5](https://www.omg.org/spec/UML/1.5/PDF) · [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

## Select an edition in compact text

Set `uml 1.5`, `uml 2.4.1`, or another supported exact edition on
its own line outside diagram blocks. Each named source document may
choose its own edition. Use `allowmixing` or `allow_mixing` when a
legacy Deployment or Component text diagram includes Class residents.
[PlantUML Deployment guide](https://plantuml.com/deployment-diagram)

Use `node dist/cli.js versions --json` for the
available editions. MCP clients can pass `umlVersion` to
`inkstick_notations` for the selected vocabulary and policy.

```sh
node dist/cli.js compile examples/deployment-legacy.ink
npm run examples -- deployment-legacy
```
