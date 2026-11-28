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

## CLI and MCP

Select `--format map` or use a `.map` output path. Map exports use the
same page selection, naming and pixel scale as PNG. For multiple outputs,
use `--output-dir`, or select a single `--document` or `--page`.

```sh
node dist/cli.js render examples/sequence-pickup-map.ink --scale 2 -o output/pickup.map
node dist/cli.js render examples/sequence-pickup-map.ink --scale 2 -o output/pickup.png
```

`inkstick_render` accepts `format: "map"`, `scale`, `renderer`, `document`
and `page`. The HTML resource uses the `text/html` media type. The
`imageMap` summary contains the pixel dimensions and rectangular areas
for the selected artifact. Each document or page in a batch carries its
own summary.
