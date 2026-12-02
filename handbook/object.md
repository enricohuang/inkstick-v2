<script setup>
import cart from '../docs/previews/object.png';
import reservation from '../docs/previews/object-reservation.png';
</script>

# Object diagrams

What is in this cart right now? An Object diagram shows specific things,
their values, and the connections among them at one moment. UML calls
each of those things an **instance**.

**Overview** · [Syntax reference](./diagrams/object/syntax.md) · [Examples and use cases](./diagrams/object/examples.md)

## Show a cart at checkout

Start with the underlined name **cart : Cart**. Read it as “this object
is named cart and belongs to the Cart class.” In that box, `quantity = 2`
is a **slot**, a value for one of its features. Follow the line to the
Book instance. That line is a link between those two objects.

<DiagramFigure :src="cart" :width="580"
  alt="A named Cart instance has quantity 2 and is linked to a named Book instance."
  caption="The object names identify one cart and one item in this particular snapshot." />

[Run the cart example](./diagrams/object/examples.md#show-a-cart-at-checkout).

### Try a different cart quantity

[Change the quantity on this cart](./diagrams/object/examples.md#try-a-different-cart-quantity).

## See a reservation as a snapshot

Find `acct42` and `r17` in the names at the top of the boxes. The link
records one actual reservation associated with this account. Turn to
[Class diagrams](./class.md#describe-parcel-reservations) for the
types and the number of reservations any account may hold.

<DiagramFigure :src="reservation" :width="590"
  alt="Pickup account acct42 has customer ID 42 and is linked to parcel reservation r17 with code 6421."
  caption="Object gives names and values to one concrete example of the reservation relationship." />

[Run the reservation snapshot](./diagrams/object/examples.md#see-a-reservation-as-a-snapshot).
[OMG UML 2.5.1 §9.8](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

Does the link from acct42 to r17 tell you how many reservations an account may hold?

::: details Read the answer
It shows one link in this snapshot. To find the allowed count for an account, read the multiplicity at the reservation end in the [Class view](./class.md#read-the-association-ends).
:::
