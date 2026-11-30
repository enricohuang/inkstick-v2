# Typeset a mathematical expression

Use `compileMath({ syntax, source })` to make a vector resource with
matching dimensions, baseline and a MathML companion. Set `syntax` to
`"latex"` or `"asciimath"`. The result is immutable and includes the
glyph outlines, which keeps its dimensions independent of system fonts.

```sh
node examples/math-vector.mjs latex '\frac{a+b}{c}' > fraction.svg
node examples/math-vector.mjs asciimath 'sqrt(x^2 + y^2)' > distance.svg
```

`mathFootprint(reference, size)` scales the dimensions and baseline
together. `mathPackages` lists the fixed TeX packages. Macros declared in
an expression stay local to that expression.

`MathError` identifies invalid expressions and supported resource
limits. Reduce deeply nested expressions or split formulas longer than
4,096 characters. A displayed side can be at most 8,192 logical pixels.
The renderer uses the bundled mathematical glyph data for each outline.

[Runnable SDK example](../examples/math-vector.mjs) · [MathJax 4.1 SVG options](https://docs.mathjax.org/en/v4.1/options/output/svg.html) · [MathML Core §2](https://www.w3.org/TR/2025/CR-mathml-core-20250624/#mathml-fundamentals)

## Include a formula in a diagram caption

Use `<math>a < b</math>` for AsciiMath or
`<latex>\frac{a+b}{c}</latex>` for TeX in a compact display caption.
Canonical JSON uses the same tags with `textFormat: "creole"` and JSON
backslash escaping. Keep each formula inside its single display row.
Source escape sequences resume after the closing tag.

```sh
npm run examples -- math-captions
```

The formula uses its own baseline and wrap footprint in either drawing
style. Caption colors, sizes and links also apply to the formula.
The drawing's passive SVG metadata includes the full font license.
Fenced code displays the literal spelling.

[Runnable math captions](../examples/math-captions.ink) · [PlantUML AsciiMath and LaTeX](https://plantuml.com/ascii-math)

PNG stores the formula font license in the `Math font notice` field.
PDF attaches `inkstick-math-font-license.txt` once per document.
EPS and LaTeX record the license in passive comments, Visio XML keeps it
in the document description, and HTML retains it in the graphic overview.
Terminal output shows `[asciimath: …]` or `[latex: …]`.

```sh
inkstick render examples/math-captions.ink --no-metadata -o calculation.pdf
inkstick render examples/math-captions.ink --no-metadata -o calculation.png
inkstick render examples/math-captions.ink --format utxt -o calculation.utxt
```

[PDF output](pdf-export.md) · [Terminal output](terminal-text.md) · [Font license](../third_party/mathjax-tex-font/OFL.txt)
