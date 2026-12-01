# Caption insets

Set `TextStyle.padding` to reserve clearance around a measured caption.
Use a number for uniform spacing or name all four sides in logical
pixels. The top and bottom apply once to the entire block, including
authored or wrapped lines. Horizontal insets keep each row inside the
same text area.

Outer frame padding and text padding add together. For example, a
document caption can use `style.padding` around the frame contents and
`style.text.padding` around its lettering. A Sequence participant's
heading and stereotypes share inherited vertical insets. A separate
stereotype padding setting gives those captions their own clearance.

```sh
npm run examples -- canonical-caption-insets
```

[Runnable cargo record](../examples/canonical-caption-insets.json) · [CSS Box Model Level 3 §2.1](https://www.w3.org/TR/css-box-3/#box-edges)
