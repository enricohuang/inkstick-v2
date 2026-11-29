# Drawing XMI

Use the SDK's `exportXmi` to serialize a validated Class or Object
drawing to a consumer-oriented XMI carrier. It accepts a builder,
canonical JSON or compact text. The result contains XML, the canonical
model, the serialization profile, element counts and diagnostics.

```sh
node examples/drawing-xmi.mjs argo > catalogue.xmi
node examples/drawing-xmi.mjs --object script > loans.xmi
```

The Class and Object carriers declare XMI 1.1 and UML 1.4. They preserve
the drawing's original edition in tagged data. `standard` emits
classifiers and features. `star` also emits supported relationships.
`argo` and `script` include package containment and use alternate
reference spellings. The SDK defaults to `star`. Use `metadata: true`
to include the canonical model and the supplied text in an XML extension.

Object slots remain Attribute carriers and Links remain associations
with passive canonical data. Use native model interchange for resolved
UML Instances, Slot identities or cross-resource semantic objects.
[Native model interchange](semantic-resources.md)

The legacy Association and Classifier roles are defined by UML 1.4
§§2.5.2.3, 2.5.2.5 and 2.5.2.10. PlantUML documents the classifier-only,
StarUML and ArgoUML dialect names and their respective use cases.
[OMG UML 1.4](https://www.omg.org/spec/UML/1.4/PDF) · [PlantUML XMI](https://plantuml.com/xmi)

## Sequence carriers

Sequence notes become owned UML Comments on their Interaction or operand.
The modern carriers reference the annotated Lifelines, and the Argo
carrier stores the participant list in the Comment's tagged value.
Enable metadata to retain the complete drawing options and links.

Export the centered-note example to a drawing carrier.

```sh
node dist/cli.js render examples/sequence-centered-notes.json --format xmi -o output/sequence-notes.xmi
```

[Centered Sequence notes](../examples/sequence-centered-notes.json) · [UML 2.4.1 Infrastructure, §9.5.1 Comment](https://www.omg.org/spec/UML/2.4.1/Infrastructure/PDF)

```sh
node examples/drawing-sequence-xmi.mjs > pickup.xmi
node examples/drawing-sequence-xmi.mjs --argo > pickup-collaboration.xmi
```

`standard`, `star` and `script` emit a UML 2.4.1 Interaction under
XMI 2.1. They retain known lifelines, message ends, combination operands,
opaque guards and complete same-scope execution pairs. A found or lost
message has a single known end. A displayed boundary has no Gate identity.
Anchors, reference captions and view-only frames remain passive data.

`argo` emits a UML 1.4 Collaboration under XMI 1.2. It represents
participants through ClassifierRoles and messages through role and
action references. Fragments flatten to messages in source order.
Predecessor assertions apply to unfragmented sequences.

See UML 1.4 §§2.10.2.3–2.10.2.4, 2.10.2.6 and 2.10.2.8, UML 2.4.1
Superstructure §§14.3.2–14.3.3, 14.3.7 and 14.3.17–14.3.21, and
XMI 2.1 §§4.5.3 and 6.4.
[OMG UML 1.4](https://www.omg.org/spec/UML/1.4/PDF) · [OMG UML 2.4.1 Superstructure](https://www.omg.org/spec/UML/2.4.1/Superstructure/PDF) · [OMG XMI 2.1](https://www.omg.org/spec/XMI/2.1/PDF)

## State carriers

```sh
node examples/drawing-state-xmi.mjs > locker.xmi
node examples/drawing-state-xmi.mjs --argo > locker-legacy.xmi
```

`standard`, `star` and `script` emit StateMachine-owned Regions and
State-owned connection points under UML 2.4.1 and XMI 2.1. A Transition
uses the closest common containing Region, with a diagnostic if it
needs the fallback root Region. Its guard and effect use distinct
opaque elements. Trigger captions remain passive without an Event identity.

`argo` uses a UML 1.4 CompositeState carrier. Choose it for a legacy Region
that serves as a Transition endpoint. A displayed frame becomes a Comment.

See UML 1.4 §§2.12.2.3, 2.12.2.7, 2.12.2.11 and 2.12.2.17, and
UML 2.4.1 Superstructure §§15.3.8, 15.3.10, 15.3.12 and 15.3.14.
[OMG UML 1.4](https://www.omg.org/spec/UML/1.4/PDF) · [OMG UML 2.4.1 Superstructure](https://www.omg.org/spec/UML/2.4.1/Superstructure/PDF)

## Component, Package, Deployment and Use Case carriers

```sh
node examples/drawing-structural-xmi.mjs > dispatch.xmi
node examples/drawing-structural-xmi.mjs --argo > dispatch-legacy.xmi
```

The UML 2.4.1 carrier includes resolved Dependencies, Realizations,
binary Associations, Generalizations, Package imports and merges, and
Use Case Includes. It retains captions and unsupported mappings in passive
annotations. A typed Extend needs resolved ExtensionPoint identities.
An assembly glyph or drawn port has no XMI ConnectorEnd ownership on its own.

UML 2 Deployments are owned by the location and designate the deployed
Artifact. Manifestations are owned by the Artifact and target its
implemented element. `argo` carries UML 1.4 implementation associations
and ElementResidence roles. Legacy visual nesting preserves the
applicable role without creating false namespace ownership.

See UML 1.4 §§2.5.2.12, 2.5.2.18 and 2.5.2.29, and UML 2.5.1
§§7.8.11, 10.5.6, 12.4.6, 18.2.4, 19.5.4 and 19.5.9.
[OMG UML 1.4](https://www.omg.org/spec/UML/1.4/PDF) · [OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF)

## Use the CLI and MCP

```sh
node dist/cli.js render examples/drawing-xmi-collection.puml --format xmi --xmi-dialect star --output-dir output/xmi
node dist/cli.js render examples/drawing-xmi-collection.puml --format xmi --document pickup -o output/pickup.xmi
```

Use `exportXmiDocuments` to collect a bounded batch or
`iterateXmiDocuments` to stream. Use `document` to select a source ID or
ordinal and `page` to select a logical output. One artifact represents an
independent document. A visual page grid cannot divide its identity space.

For MCP, call `inkstick_render` with `format: "xmi"` and optional
`xmiDialect`, `document`, `page` and `metadata`. The tool returns XML
resources, diagnostic details and canonical document identities.
