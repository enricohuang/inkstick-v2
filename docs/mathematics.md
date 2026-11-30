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
