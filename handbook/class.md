<script setup>
import generalization from '../docs/previews/class.png';
import reservations from '../docs/previews/class-reservations.png';
</script>

# Class diagrams

What information belongs to a reservation, and how many reservations
can a pickup account hold? A Class diagram shows kinds of things and the
relationships allowed between them. Each **class** describes a type of
object, such as a parcel reservation.

**Overview** · [Syntax reference](./diagrams/class/syntax.md) · [Examples and use cases](./diagrams/class/examples.md)

## Declare two classes

Start at Article and follow the line to the hollow triangle at Entry.
Read it as “an Article is a kind of Entry.” UML calls this relationship
**generalization**. The triangle identifies the more general type
wherever the boxes sit.

<DiagramFigure :src="generalization" :width="288"
  alt="Article and Entry appear in separate class boxes. A line from Article ends in a hollow triangle at Entry."
  caption="Read from Article to the triangle at Entry, the more general class." />

[Run the two-class example](./diagrams/class/examples.md#declare-two-classes).
[OMG UML 2.5.1 §§9.2.3.2 and 9.2.4.2](https://www.omg.org/spec/UML/2.5.1/PDF)

## Describe parcel reservations

Start with the name at the top of each box, then look at the two
connections to Parcel reservation. **Priority reservation** points to
it with a triangle, just like Article points to Entry. **Pickup account**
connects to it with an association labeled **holds**. An association
relates objects of the two classes.

<DiagramFigure :src="reservations"
  alt="Pickup account holds Parcel reservation, with 1 at the account and 0..* at the reservation. Priority reservation specializes Parcel reservation."
  caption="The holds line shows which objects connect and how many are allowed at each end." />

[Run the parcel reservation example](./diagrams/class/examples.md#describe-parcel-reservations).

### Read the member compartments

Below the type name, look for the lists of **attributes**, which hold
values, and **operations**, which describe actions. In the reservation
box, `code` is an attribute and `isExpired()` is an operation.
[Read the member syntax](./diagrams/class/syntax.md#declare-fields-and-operations).

### Read the association ends

To read the count, pick one object and look at the far end of the line.
For one pickup account, `0..*` at Parcel reservation means zero or more
reservations. Pick one reservation and the `1` at Pickup account gives
exactly one account.
[Read both ends in the worked case](./diagrams/class/examples.md#read-the-association-ends).
[OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

### Try an account with at most one reservation

[Change the reservation limit and check the result](./diagrams/class/examples.md#try-an-account-with-at-most-one-reservation).

## Inspect the canonical relationship

[Compile the reservation model and inspect its endpoints](./diagrams/class/examples.md#inspect-the-canonical-relationship).
Use [Object diagrams](./object.md) when the question concerns a named
account and one specific reservation linked to it.

## Check your reading

Can a pickup account exist before it has a reservation?

::: details Read the answer
Yes. Start with one Pickup account and look across the **holds** line. The lower bound of `0..*` at Parcel reservation allows that account to have zero reservations. The `1` at the account end answers a different question about the owner of each reservation.
:::
