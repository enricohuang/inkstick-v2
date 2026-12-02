# Deployment diagrams — Syntax

[Overview](../../deployment.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text for a hosting view or canonical JSON for explicit bindings. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/deployment.ink

```sh
node dist/cli.js compile examples/deployment.ink
```

Look for `Runtime.parent: "Edge"`, `Service.parent: "Runtime"`, and
the association from Edge to Store. [Render the hosting view](./examples.md#place-a-tracking-service-on-an-edge-device).

## Declare hosts and artifacts

| Task | Compact form | Compiled meaning |
| --- | --- | --- |
| Name a machine | `node "Edge computer" as Edge` | A device with the ID `Edge`. |
| Place a runtime inside a device | `node "JavaScript runtime" as Runtime <<executionEnvironment>>` inside the device's braces | An execution environment whose parent is the enclosing device. |
| Place a file or package | `artifact "tracking.tgz" as Service` inside the runtime's braces | An artifact whose parent is that runtime. |
| Name a link between devices | `Edge -- Store : secure channel` | An association with the label `secure channel`. |

## Distinguish dependency captions from explicit bindings

In the compact example, `Migration ..> Store : <<deploy>>` gives a
dependency the caption «deploy». To capture a Deployment binding
in canonical JSON, set `implementationBinding.kind` to `deployment`
on a dependency from the artifact to its deployment target. For
Manifestation in the current UML 2.x profile, use
`implementationBinding.kind: "implementation"` from the artifact to
the element it embodies.
[See both explicit bindings](./examples.md#bind-an-artifact-to-a-runtime-and-a-component).

UML 1.x profiles include different hosting and implementation rules.
[UML edition guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/uml-editions.md#legacy-deployment-implementation-and-residence)
· [OMG UML 2.5.1 §§19.2–19.3](https://www.omg.org/spec/UML/2.5.1/PDF)
· [PlantUML Deployment syntax](https://plantuml.com/deployment-diagram)
