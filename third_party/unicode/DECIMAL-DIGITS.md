# Unicode 15.0.0 decimal digit values

- [UnicodeData.txt](https://www.unicode.org/Public/15.0.0/ucd/UnicodeData.txt)
  SHA-256 `806e9aed65037197f1ec85e12be6e8cd870fc5608b4de0fffd990f689f376a73`.
- [Unicode License v3](https://www.unicode.org/license.txt).
  The complete copyright and permission notice is [included](LICENSE.txt).

`src/preprocess/integers.ts` includes the zero code point from each group
of ten decimal digits in the Basic Multilingual Plane. These are the rows
of the pinned UnicodeData file with general category `Nd`, decimal value
`0`, and a four-digit code point.

```sh
awk -F ';' '$3 == "Nd" && $7 == "0" && length($1) == 4 { print $1 }' UnicodeData.txt
```

The Basic Multilingual Plane limit follows the UTF-16 `char` overload
used by Java's integer conversion. Java SE 21 uses Unicode 15.0 for
character properties.
[Java SE 21 Character](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Character.html#unicode-conformance)
