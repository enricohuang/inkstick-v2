# PNG image maps

The [parcel pickup example](../examples/sequence-pickup-map.ink) links a
Sequence message caption to a web page and gives another caption a passive
tooltip. After building, generate both the PNG and its HTML page.

```sh
node examples/image-map.mjs output/pickup-map
```

Open `output/pickup-map/pickup.html`. Click **Open pickup guide** or hover
on **Locker confirmed**. The example works with the bundled fonts and both
renderers.

```js
import { renderMappedPng } from '@inkstick/core';

const image = await renderMappedPng(source, { name: 'pickup_map', scale: 2 });
```

Use `image.png` for the image and `image.map` for the `<map>` markup. The
matching `<img>` uses `usemap="#pickup_map"` and the returned `width` and
`height`. `image.areas` contains the same rectangular coordinates and link
labels for callers building their own HTML. The optional `target` applies
to linked areas. Tooltips without URLs have no `href`.

Use `renderImageMap` to produce a map from diagram input or `svgToImageMap`
for a previously rendered, measured SVG. Use the same scale for the PNG and
map. For a cropped page, pass its SVG to `svgToImageMap` so its hit areas
share that page's viewport. Area precedence follows the HTML image-map
processing model. [WHATWG HTML §§4.8.12–4.8.14](https://html.spec.whatwg.org/multipage/image-maps.html)
