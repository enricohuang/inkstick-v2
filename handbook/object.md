<script setup>
import figure1 from '../docs/previews/object.png';
</script>

# Object diagrams

Use an Object diagram to show a snapshot of particular instances. A [Class diagram](./class.md) can define what a cart and a book are. An Object diagram can show one cart, its current quantity, and the book to which it is linked.

## Show a cart at checkout

Run the command from the [built checkout](./quickstart.md).

<<< ../examples/object.ink

```sh
node dist/cli.js render examples/object.ink --renderer inkstick --scale 2 --no-metadata -o output/object.png
```

<DiagramFigure :src="figure1" :width="580"
  alt="Underlined cart of type Cart has quantity 2 and connects to an underlined item of type Book."
  caption="The labels name particular instances. The line connects this cart to this item." />

`object "cart : Cart" as cart` gives the box its instance-and-class caption
and gives the source an alias for the link. The underlined header marks an
instance. The body is a slot display. Here `quantity = 2` gives the cart a
value for that feature. `cart - item` adds the link; the compiled edge kind
is `link`.

Use a different alias for each instance even when two boxes show the same
class name. In JSON the labels and IDs remain separate, the slot display
row is in `attributes`, and the edge refers to the IDs. The SDK also has
a native instance-slot API for queries against model features.
[Object link guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/object-link-views.md) ·
[Native instance slots](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md#instance-slots)
