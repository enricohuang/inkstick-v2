# Encode a local sprite

Turn the supplied [receiving stamp](../examples/receiving-stamp.svg) into
an eight-level sprite and use it in a Sequence caption. Run these commands
with the installed CLI from the checkout containing the example.

```sh
mkdir -p output
inkstick sprite examples/receiving-stamp.svg --levels 8 --name receipt --compressed > output/receipt.ink
printf 'Clerk -> Desk: Received <$receipt>\n' >> output/receipt.ink
inkstick render output/receipt.ink -o output/receipt.svg
```

`--levels` accepts `4`, `8`, or `16` and defaults to `16`. Omit `--name`
to derive the name from the image filename. `--compressed` writes a
single encoded token. Omit it for one hexadecimal digit per pixel.
Use `--json` on stdout to inspect the sprite dimensions and pixel rows
alongside the compact declaration.

The SDK offers `imageToSprite` and `spriteSource` for the same operations.
[PlantUML Sprites, Encoding Sprite](https://plantuml.com/sprite)
