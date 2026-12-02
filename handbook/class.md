<script setup>
import generalization from '../docs/previews/class.png';
import reservations from '../docs/previews/class-reservations.png';
</script>

# Class diagrams

Use a Class diagram to show the kinds of objects in a system, the information
and operations they expose, and how they relate. Start with two kinds of
publication, then apply the same notation to parcel reservations.

## Declare two classes

Run the commands in this chapter from the [built checkout](./quickstart.md).
This example says that an Article is a specialized kind of Entry.

<<< ../examples/class.ink

```sh
node dist/cli.js render examples/class.ink --renderer inkstick --scale 2 --no-metadata -o output/class.png
```

<DiagramFigure :src="generalization" :width="288"
  alt="Article is the upper class box, with a hollow triangular arrowhead at Entry below."
  caption="The hollow triangle points to Entry, the more general class." />

- `diagram class` selects the Class reader.
- `class "Article" as Article` declares the displayed caption and the ID used
  by relationships. The two happen to match here. A caption can contain spaces
  while its alias stays short.
- `Article --|> Entry` creates a generalization from Article to Entry.
  Read the triangle end for the general class wherever the boxes are placed.

[OMG UML 2.5.1 §§9.2.3.2 and 9.2.4.2](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Class spelling](https://plantuml.com/class-diagram)

## Describe parcel reservations

A pickup account can hold several parcel reservations. A priority reservation
is a specialized reservation. This example adds typed attributes, operations,
and a directed association with a multiplicity at each end.

<<< ../examples/class-reservations.ink

```sh
node dist/cli.js render examples/class-reservations.ink --renderer inkstick --scale 2 --no-metadata -o output/class-reservations.png
```

<DiagramFigure :src="reservations"
  alt="Pickup account and priority reservation both connect to parcel reservation. The holds association has a 1 at the account and 0..* at the reservation. The generalization triangle is at parcel reservation."
  caption="The open arrow marks the holds association. The hollow triangle marks the generalization to Parcel reservation." />

### Read the member compartments

Braces enclose member rows. `- customerId: String` is a private attribute
with type `String`. `+ requestPickup(parcelId: String): Reservation` is a
public operation with one typed parameter and return type `Reservation`.
Parentheses identify an operation, including empty parentheses in
`isExpired()`. In the picture, look for attributes above operations in
each class box. [Member presentation guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/member-presentation.md)

### Read the association ends

In `Account "1" --> "0..*" Reservation : holds`, the quotes attach the
multiplicities to the adjacent classes. The `1` at Account means exactly one
account for each reservation. The `0..*` at Reservation means zero or more
reservations for each account. The open arrow points toward the Reservation
end and the text after the colon labels the association. The separate hollow
triangle identifies the general class for Priority.
[OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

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
[core concepts](./concepts.md#model-semantics-and-layout) and the
[equivalent JSON and JavaScript inputs](./authoring.md).
