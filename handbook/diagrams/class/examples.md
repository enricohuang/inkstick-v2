<script setup>
import generalization from '../../../docs/previews/class.png';
import reservations from '../../../docs/previews/class-reservations.png';
import implementation from '../../../docs/previews/class-implements.png';
</script>

# Class diagrams — Examples and use cases

[Overview](../../class.md) · [Syntax reference](./syntax.md) · **Examples**

- [Show that an Article is a kind of Entry](#declare-two-classes)
- [Show fields, operations, and reservation counts](#describe-parcel-reservations)
- [Show how a class implements an interface](#show-how-a-class-implements-an-interface)

Run the commands on this page from the root of the [built checkout](../../quickstart.md).

## Declare two classes

In this picture, each box names a kind of thing. Start at Article and
follow the line to the triangular tip at Entry.

<<< ../../../examples/class.ink

```sh
node dist/cli.js render examples/class.ink --renderer inkstick --scale 2 --no-metadata -o output/class.png
```

<DiagramFigure :src="generalization" :width="288"
  alt="Article is the upper class box, with a hollow triangular arrowhead at Entry below."
  caption="The hollow triangle points to Entry, the more general class." />

- `diagram class` selects the Class reader.
- In `class "Article" as Article`, the quoted name is the caption in the box.
  The alias after `as` is the ID used by relationships. The two names can
  differ, as in the [caption exercise](../../concepts.md#change-a-caption).
- Read `Article --|> Entry` as “an Article is a kind of Entry.” This
  relationship is called **generalization**. The hollow triangle identifies
  the general class wherever the boxes are placed.

[OMG UML 2.5.1 §§9.2.3.2 and 9.2.4.2](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Class spelling](https://plantuml.com/class-diagram)

## Describe parcel reservations

A pickup account can hold several parcel reservations. A priority
reservation is a special kind of reservation. When you read the picture,
start with the class names at the top of their boxes. Then read the two
lines that reach Parcel reservation and compare their arrowheads.

<<< ../../../examples/class-reservations.ink

```sh
node dist/cli.js render examples/class-reservations.ink --renderer inkstick --scale 2 --no-metadata -o output/class-reservations.png
```

<DiagramFigure :src="reservations"
  alt="Pickup account and priority reservation both connect to parcel reservation. The holds association has a 1 at the account and 0..* at the reservation. The generalization triangle is at parcel reservation."
  caption="The open arrow marks the holds association. The hollow triangle marks the generalization to Parcel reservation." />

### Read the member compartments

Inside a class box, the upper member compartment lists **attributes**,
the values an object can hold. The lower compartment lists **operations**,
the actions you can ask of it. In source, braces enclose both kinds of row.

- `- customerId: String` declares a private text value. The prefix `-`
  marks private visibility, and `String` is its type.
- `+ requestPickup(parcelId: String): Reservation` declares a public
  operation. It takes a text parcel ID and returns a reservation. The
  parentheses list its inputs. An operation with no inputs, such as
  `isExpired()`, still has the parentheses.

The figure can use visibility icons for the `-` and `+` prefixes.
[Member presentation guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/member-presentation.md)

### Read the association ends

An **association** connects objects of two classes. The label after the
colon names the connection. In `Account "1" --> "0..*" Reservation : holds`,
the open arrow points to Reservation. The hollow triangle on the other line
still means that Priority specializes Reservation.

The range at an association end is its **multiplicity**. Pick one object
from the opposite end to read each number.

| Pick one | Read at the opposite end | Meaning |
| --- | --- | --- |
| Parcel reservation | `1` beside Pickup account | The reservation belongs to exactly one account. |
| Pickup account | `0..*` beside Parcel reservation | The account can hold zero or more reservations. |

[OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

### Try an account with at most one reservation

```sh
mkdir -p output
cp examples/class-reservations.ink output/reservation-limit.ink
```

In the copied file, change `"0..*"` to `"0..1"` on the holds line.

```sh
node dist/cli.js render output/reservation-limit.ink -o output/reservation-limit.svg
```

Check that the Reservation end now reads `0..1`, meaning an account may
have no reservation or one reservation. The Account end still reads `1`
and the triangle for Priority still points to Reservation.

## Show how a class implements an interface

A receipt archive needs to offer the repository contract. Declare the
operation on the interface and point a realization arrow from the class
to that interface.

<<< ../../../examples/class-implements.ink

```sh
node dist/cli.js render examples/class-implements.ink --renderer inkstick --scale 2 --no-metadata -o output/class-implements.png
```

<DiagramFigure :src="implementation" :width="350"
  alt="The File archive box is connected by a dashed line with a hollow triangle at the Receipt repository interface, which lists save."
  caption="The dashed realization line points to the interface whose save operation the archive provides." />

Compare the shaft with the generalization in the first example. Both
have hollow triangles. Here the dashed shaft and the interface label
tell you that the archive realizes a contract.
[OMG UML 2.5.1 §10.4](https://www.omg.org/spec/UML/2.5.1/PDF)

## Inspect the canonical relationship

```sh
node dist/cli.js compile examples/class-reservations.ink -o output/class-reservations.json
```

Find the `holds` entry in `edges`. Its relationship fields are shown below.
The compiled entry also includes an edge layout preference.

```json
{
  "from": "Account",
  "to": "Reservation",
  "kind": "directed-association",
  "label": "holds",
  "sourceMultiplicity": "1",
  "targetMultiplicity": "0..*"
}
```

The fields use IDs from `as`, so a change to a quoted caption leaves the
ends intact. Model endpoints and layout direction are separate. See
[core concepts](../../concepts.md#model-semantics-and-layout) and the
[equivalent JSON and JavaScript inputs](../../authoring.md).

Use [Object diagrams](../../object.md) to show one particular account and the
objects it is linked to at a specific moment.
