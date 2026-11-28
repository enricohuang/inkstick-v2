# Terminal text

Use `terminalWidth` when aligning labels in a monospace terminal.

```sh
node examples/terminal-width.mjs
```

```js
import { terminalWidth } from '@inkstick/core';

terminalWidth('貨物'); // 4
terminalWidth('e\u0301'); // 1
terminalWidth('👩‍💻'); // 2
```

One extended grapheme occupies a single span. Wide and fullwidth characters
and emoji occupy two cells. Ambiguous characters occupy one cell under the
Western terminal policy. Isolated combining marks occupy zero cells.
[Unicode UAX #11 §§4.2, 6.2 and 6.3](https://www.unicode.org/reports/tr11/tr11-44.html) · [Unicode UAX #29 §3.1.1](https://www.unicode.org/reports/tr29/tr29-47.html#Grapheme_Cluster_Boundary_Rules) · [Pinned Unicode data and notice](../third_party/unicode/PROVENANCE.md)
