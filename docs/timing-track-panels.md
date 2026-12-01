# Timing track panels

Run `npm run examples -- timing-track-panels` to see a blue panel for
the sampling track, a cream panel for the receipt track, and a highlighted
inspection window across both tracks.

Set `tracks[].style.background` directly or use a `track` style rule.
The panel starts behind the heading and extends across its track. Choose a
solid color, a gradient, or a fill pattern. Signal paint uses the separate
`signalStyle` field and can give a ribbon cell its own color.

[Runnable example](../examples/timing-track-panels.json) · [SVG 2 §3.4 rendering order](https://www.w3.org/TR/SVG2/render.html#RenderingOrder)
