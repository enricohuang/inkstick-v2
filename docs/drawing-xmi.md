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
