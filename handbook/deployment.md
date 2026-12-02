<script setup>
import hosting from '../docs/previews/deployment-text.png';
</script>

# Deployment diagrams

Which computer hosts the tracking service, and how does it reach the
store? A Deployment diagram shows the machines or **devices**, the
places where software runs, the files they host, and the connections
between devices.

**Overview** · [Syntax reference](./diagrams/deployment/syntax.md) · [Examples and use cases](./diagrams/deployment/examples.md)

## Place a tracking service on an edge device

Start with the large Edge computer box. Inside it, find JavaScript
runtime, an **execution environment** where code can run. The archive
`tracking.tgz` is an **artifact**, a file used by the service. The
manifest is drawn inside the archive. Follow **secure channel** between
Edge computer and Tracking store to see which devices communicate.

<DiagramFigure :src="hosting"
  alt="Edge computer contains a JavaScript runtime with tracking.tgz and its manifest. A secure channel connects the computer to the tracking store."
  caption="Read the nested boxes from outside to inside to locate the hosted artifact." />

The line identifies a communication path. A
[Sequence diagram](./sequence.md) shows what messages are sent across it.
Use [Component diagrams](./component.md) to describe the roles of the
software units themselves.
[Run the hosting example](./diagrams/deployment/examples.md#place-a-tracking-service-on-an-edge-device).
[OMG UML 2.5.1 §§19.2–19.3](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

If the tracking archive moves to another runtime, which part of the picture needs to change?

::: details Read the answer
Find the box containing `tracking.tgz`. Its enclosing execution environment identifies its host. Move the artifact under the new runtime in the model. The **secure channel** describes the connection between devices.
:::
