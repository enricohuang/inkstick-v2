# Rendered examples

After [building Inkstick](../README.md#development), render any source linked below.
Use a `.png` output path for a raster image or `.svg` for a vector image.

```sh
node dist/cli.js render examples/class.json --scale 2 -o output/class.png
node dist/cli.js render examples/class.ink --renderer excalidraw --scale 2 -o output/class-excalidraw.png
```

## Class

Article specializes Entry. The [JSON model](../examples/class.json),
[compact text](../examples/class.ink), and [JavaScript builder](../examples/class-builder.mjs)
produce the same canonical model.

| Inkstick renderer | Excalidraw renderer |
| --- | --- |
| <img src="previews/class.png" alt="Article specializes Entry, drawn with the Inkstick renderer" width="240"> | <img src="previews/class-excalidraw.png" alt="Article specializes Entry, drawn with the Excalidraw renderer" width="240"> |

## Object

The cart instance has a quantity slot and links to a book instance.
Rendered from [compact text](../examples/object.ink). A [JSON model](../examples/object.json)
is also available.

<img src="previews/object.png" alt="cart of type Cart has quantity 2 and links to item of type Book" width="580">

## Package

Reader and Book sit in the Shelf package, nested inside Library. Catalog
has a dependency on Book across the package boundary.
Rendered from [compact text](../examples/package.ink). A [JSON model](../examples/package-diagram.json)
is also available.

<img src="previews/package.png" alt="Library contains Shelf with Reader and Book, while Catalog depends on Book from outside Library" width="380">

## Component

The Picker component sends work to a queue, which depends on the dispatch
contract. [Compact text](../examples/component.ink)

<img src="previews/component.png" alt="Fulfillment contains Picker, which enqueues work on Work queue, and the queue depends on Dispatch contract" width="336">

## Component interfaces

The payment gateway provides the Approval API and Checkout requires currency
rates. [JSON model](../examples/component-interfaces.json)

<img src="previews/component-interfaces.png" alt="Approval API is a ball on Payment gateway and Currency rates is a socket on Checkout" width="504">

## Composite Structure

The parcel feed connects to the Sorter assembly at a boundary port. The
sorter delegates to its inspection part, which connects to the routing part.
[JSON model](../examples/composite-ports.json)

![Parcel feed connects to Sorter, where the inspection part passes a route command to the routing part](previews/composite-ports.png)

## Deployment

A JavaScript runtime on the edge computer contains the tracking artifact and
its manifest. A channel connects the edge computer to the tracking store.
[JSON model](../examples/deployment.json)

<img src="previews/deployment.png" alt="Edge computer contains a runtime with tracking.tgz and its manifest, connects to Tracking store, and schema.sql deploys to the store" width="730">

## Use Case

A recipient collects a parcel, which includes verifying a pickup code.
Requesting help extends collection. The preview uses [compact text](../examples/use-case.ink).
The [JSON example](../examples/use-case.json) adds an extension guard.

<img src="previews/use-case.png" alt="Recipient connects to Collect parcel inside Parcel locker, with include to Verify pickup code and an extension from Request help" width="383">

## Sequence

Reader sends a lookup message to Library, which replies with a result.
[Compact text](../examples/sequence.ink) · [JSON model](../examples/sequence.json)

<img src="previews/sequence.png" alt="Reader sends lookup to Library, and Library returns found on a dashed arrow" width="440">

### Parcel pickup

Four lifelines trace the pickup from the initial scan to an approved
collection or a request for a new code. The example uses numbered messages,
an activation, and an `alt` frame. [Compact text](../examples/sequence-parcel-pickup.ink)

[<img src="previews/sequence-parcel-pickup.png" alt="Recipient scans a pickup code at a locker. The service checks with the parcel register, records an approved collection, or asks for a new code if the code expired." width="720">](previews/sequence-parcel-pickup.png)

```sh
node dist/cli.js render examples/sequence-parcel-pickup.ink --renderer excalidraw --scale 2 -o output/parcel-pickup.png
```

## Activity

A pickup code decision splits the workflow into two branches. Both paths
join before recording the attempt. [Compact text](../examples/activity-conditional.ink)

<img src="previews/activity.png" alt="A valid pickup code opens the locker, an invalid one prompts for another code, and both branches record the attempt" width="420">

## State

A pickup request moves the locker from Locked into the nested Pickup state.
A guarded scan transition unlocks the door. [Compact text](../examples/state.ink)

<img src="previews/state.png" alt="Locker enters Pickup from Locked, opens the door after a scan with an active code, then completes after the door closes" width="360">

## Interaction Overview

A reservation workflow branches between retrying availability lookup and
sending confirmation. [JSON model](../examples/interaction-overview.json)

<img src="previews/interaction-overview.png" alt="Availability lookup leads to a reservation decision, which loops back on retry or sends confirmation when accepted" width="490">

## Communication

Numbered messages show a patron requesting a hold and the lending desk and
catalog checking and recording availability. [JSON model](../examples/communication.json)

![Patron requests a hold, the lending desk checks availability, and the catalog records the hold when available](previews/communication.png)

## Timing

Call button and elevator states share a timeline with an arrival deadline.
[JSON model](../examples/timing.json)

![A call button requests a stop from the elevator, with a constraint to arrive within 10 seconds](previews/timing.png)

## Profile

The Audited stereotype can extend Class or Component through two candidate
Extension roles. [JSON model](../examples/profile.json)

<img src="previews/profile.png" alt="Audited defines an owner and extends Class and Component, while Critical specializes Audited" width="454">

## Flowchart

A flowchart registers a package by reading its barcode and writing the
pickup record. The preview uses [compact text](../examples/flowchart.ink).
The [JSON example](../examples/flowchart.json) shows a barcode check with a retry path.

![Start, read the barcode, write the pickup record when the code is received, then stop](previews/flowchart.png)
