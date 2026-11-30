# InterfaceRealization in the graph builder

Call `implement(client, contract)` to add a typed InterfaceRealization.
The client is a BehavioredClassifier such as a Class or Component.
The supplier is the Interface whose contract it implements. Layout
direction and stroke options preserve those endpoint roles. Call
`realize(client, supplier)` for a general Realization.

The builder emits a `realization` edge with
`realizationType: "interface"`. Drawing XMI retains the Interface
contract and its implementing classifier as separate references.

```sh
node examples/interface-realization-builder.mjs --model > archive.json
node examples/interface-realization-builder.mjs > archive.svg
```

[Archive contract example](../examples/interface-realization-builder.mjs) · [OMG UML 2.5.1 §§10.4.3 and 10.5.6, InterfaceRealization](https://www.omg.org/spec/UML/2.5.1/PDF)
