# Paint diagram views

## Paths, heads, and captions

Set the shaft, head, and caption styles independently. Place compact
relationship paint before the caption colon. A pair of colors can paint
a supported gradient. Parallel shafts reserve their own separation
while retaining a shared relationship and its semantic ends.

```sh
npm run examples -- graph-parallel-arrows relationship-reading
```

[Edge style contract](edge-style-contract.md) · [Relationship captions](structural-link-source.md)

## Symbols and fills

Select the appropriate role for a compact circle, History glyph, or
interface mark. A gradient fill and its seeded pattern belong to the
contour. Text and links can resolve a conditional foreground using the
applicable measured surface.

```sh
npm run examples -- compact-interface-fills source-history-glyph-paints document-foreground-source
```

[Compact circle paint](compact-circle-paints.md) · [Page backgrounds](page-backgrounds.md)

## Selectors and cascade

Scope a style by family and drawing role. A conditional color rule can
select a light or dark appearance. Local paint can override the selected
role without changing the measured text's canonical identity.

```sh
npm run examples -- media-graph-heads
```

[Inspect style resolution](style-resolution.md) · [Color presentation](document-exports.md#color-presentation) ·
[PlantUML style syntax](https://plantuml.com/style-evolution)
