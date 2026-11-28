# Draw Chinese, Japanese, and Korean labels

Use the original characters in quoted labels, captions, and messages.
Aliases let you refer to the same elements using short identifiers.

```plantuml
participant "注文サービス" as Order
participant "재고" as Stock
Order -> Stock : 在庫を予約
Stock --> Order : 확인
```

```sh
npm run build
node dist/cli.js render examples/cjk-sequence.ink -o output/reservation.svg
node dist/cli.js render examples/cjk-class.ink -o output/inventory.pdf
```

Both renderers choose Inkstick CJK for a grapheme covered by the
bundled fallback. They measure and draw it with the same subset of
Xiaolai SC. Each SVG embeds the subsets it uses and their license. PNG
uses those packaged files and PDF retains selectable text. The font
covers the pinned Xiaolai repertoire, with no locale-specific Han
variant selection.

[Font assets and reproduction](cjk-font-assets.md)
[Unicode 16.0.0 UAX #29 §3, Grapheme Cluster Boundaries](https://www.unicode.org/reports/tr29/tr29-45.html#Grapheme_Cluster_Boundaries)
