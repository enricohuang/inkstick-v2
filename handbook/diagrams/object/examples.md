<script setup>
import figure1 from '../../../docs/previews/object.png';
import reservationFigure from '../../../docs/previews/object-reservation.png';
</script>

# Object diagrams — Examples and use cases

[Overview](../../object.md) · [Syntax reference](./syntax.md) · **Examples**

- [Record the contents of one cart](#show-a-cart-at-checkout)
- [Show one account linked to one reservation](#see-a-reservation-as-a-snapshot)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Show a cart at checkout

<<< ../../../examples/object.ink

```sh
node dist/cli.js render examples/object.ink --renderer inkstick --scale 2 --no-metadata -o output/object.png
```

<DiagramFigure :src="figure1" :width="580"
  alt="Underlined cart of type Cart has quantity 2 and connects to an underlined item of type Book."
  caption="The labels name particular instances. The line connects this cart to this item." />

Read the underlined header `cart : Cart` as “the object named `cart`,
of class `Cart`.” The alias after `as` is the name the source uses in
the link.

A **slot** gives a value for one feature of an instance. Look inside the
cart for `quantity = 2`. The line between the boxes is a **link** between
those two instances. It comes from `cart - item`.

### Try a different cart quantity

```sh
mkdir -p output
cp examples/object.ink output/cart-quantity.ink
```

Replace `quantity = 2` with `quantity = 3`.

```sh
node dist/cli.js render output/cart-quantity.ink -o output/cart-quantity.svg
```

Check that the cart now shows a quantity of 3. The same two instances
are still linked.

## See a reservation as a snapshot

The [Class example](../../class.md#describe-parcel-reservations) says an account
can hold parcel reservations. This snapshot gives two of those objects
actual names and values.

<<< ../../../examples/object-reservation.ink

```sh
node dist/cli.js render examples/object-reservation.ink --renderer inkstick --scale 2 --no-metadata -o output/object-reservation.png
```

<DiagramFigure :src="reservationFigure" :width="590"
  alt="Underlined account acct42 with customerId 42 links to underlined reservation r17 with code 6421."
  caption="The link shows one particular example of the relationship in the Class chapter." />

The values belong to those two objects. If you draw a second reservation,
give it its own alias and instance name. To associate slot values with
shared model features for queries, see the native instance-slot API.
[Object link guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/object-link-views.md) ·
[Native instance slots](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md#instance-slots)
