# Unicode 17.0.0 East Asian Width data

- [EastAsianWidth.txt](https://www.unicode.org/Public/17.0.0/ucd/EastAsianWidth.txt)
  SHA-256 `ea7ce50f3444a050333448dffef1cadd9325af55cbb764b4a2280faf52170a33`.
- [Unicode License v3](https://www.unicode.org/license.txt)
  SHA-256 `e7a93b009565cfce55919a381437ac4db883e9da2126fa28b91d12732bc53d96`.
  The complete notice is [included](LICENSE.txt).

The local extractor selects Wide and Fullwidth assignments and merges
adjacent ranges. Run it with the pinned public data file from the repository root.

```sh
node scripts/unicode-width-data.mjs /path/to/EastAsianWidth.txt > src/render/terminal-width-data.ts
```
