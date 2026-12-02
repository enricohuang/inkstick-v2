<script setup>
import worker from '../docs/previews/component.png';
import contracts from '../docs/previews/component-interfaces.png';
</script>

# Component diagrams

Which part of the software handles a job, and what does it rely on?
A **component** is a software unit with responsibilities and
connections. Draw these units to show what they offer and what they
need from one another.

**Overview** · [Syntax reference](./diagrams/component/syntax.md) · [Examples and use cases](./diagrams/component/examples.md)

## Show a worker and its dependencies

Find the Picker box inside Fulfillment. Follow the arrow labeled
**Enqueue** to Work queue. It shows a dependency of the worker on the
queue. The next dependency runs from Work queue to the Dispatch contract.

<DiagramFigure :src="worker" :width="350"
  alt="Picker is inside Fulfillment and has a labeled Enqueue dependency to Work queue, which depends on Dispatch contract."
  caption="Fulfillment groups Picker. The arrows identify the dependencies of Picker and the queue." />

[Run the dependency example](./diagrams/component/examples.md#show-a-worker-and-its-dependencies).

## Distinguish provided and required interfaces

An **interface** names a contract between units. The ball at **Approval
API** means Payment gateway offers that interface. The open socket at
**Currency rates** means Checkout needs that interface. Each shape
describes the contract of the component it is attached to.

<DiagramFigure :src="contracts" :width="504"
  alt="Payment gateway connects to a circular ball called Approval API. Checkout connects to an open socket called Currency rates."
  caption="Read the ball as a contract the gateway offers and the socket as a contract Checkout needs." />

[Run the interface example](./diagrams/component/examples.md#distinguish-provided-and-required-interfaces).
Use [Composite Structure](./composite-structure.md) to trace a port
into a component's internal parts. Use [Deployment](./deployment.md)
to place a software unit on a device or runtime.
[OMG UML 2.5.1 §§11.6 and 11.8](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

Which component needs currency rates, and which one offers an approval API?

::: details Read the answer
Follow each interface symbol back to its component. The open socket for Currency rates belongs to Checkout. The circle for Approval API belongs to Payment gateway. These are two separately named contracts.
:::
