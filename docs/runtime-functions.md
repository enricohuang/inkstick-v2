# Preprocessing runtime functions

`%now()` returns signed 32-bit epoch seconds. It uses the same clock sample
as every implicit `%date()` call in that expansion, including calls in
included modules. Pass `runtime.now` in epoch milliseconds to make the
source reproducible across independent compilations.

`%date()` shows an English date heading. Use `%date(pattern)` to format
the sampled instant, or `%date(pattern, seconds, zone)` to format an
explicit epoch second and override the display zone. The third argument
is optional. Defaults are English (US) and UTC. Patterns can include
milliseconds, quoted literal text, local names and ISO offsets.
[PlantUML Preprocessing](https://plantuml.com/preprocessing#builtin-functions) · [Java SE 21 SimpleDateFormat](https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/text/SimpleDateFormat.html)

```js
import { parseText } from '@inkstick/core';

const source = 'Desk -> Receiver: %now() · %date("EEEE HH:mm:ss.SSS")';
const model = parseText(source, {
  runtime: { now: 1710064800123, locale: 'de-DE', timeZone: 'America/New_York' },
});
console.log(model.events[0].label);
```

Pass the same runtime object under `preprocess.runtime` with the SDK
rendering API or the MCP tools `inkstick_validate` and `inkstick_render`.
The CLI accepts `--now`, `--locale`, and `--time-zone`.

```sh
npm run examples -- runtime-calendar
node dist/cli.js compile examples/runtime-calendar.ink --locale de-DE
node dist/cli.js preprocess --now 1710064800123 --locale de-DE --time-zone America/New_York -
```

The last command reads source from stdin. Try
`Desk -> Receiver: %date("EEEE HH:mm:ss.SSS")`.
See [Service window](../examples/runtime-calendar.ink) for the runnable
two-zone example.

The explicit seconds argument takes an authored integer. Strings and
JSON numbers use epoch zero. Express seconds as an integer literal,
`%now()`, an assigned integer, or integer arithmetic.

## Seeded sampling

`%random()` returns zero or one. With one argument it samples from zero
up to the exclusive maximum. With two it uses the given minimum and
exclusive maximum. The interval width must be positive and at most
2,147,483,647. Convert a string or JSON number to an authored integer
with `%intval(value)`. Its decimal syntax allows an ASCII sign and
Unicode Basic Multilingual Plane decimal digits.
[PlantUML Preprocessing](https://plantuml.com/preprocessing) · [Unicode decimal data](../third_party/unicode/DECIMAL-DIGITS.md)

Set `runtime.seed` or CLI `--random-seed` to reproduce the random stream.
An expansion and its includes share a single stream. Independent
documents reset it from the supplied seed, which defaults to 23.

```sh
npm run examples -- runtime-sampling
node dist/cli.js compile examples/runtime-sampling.ink --random-seed 91
```

The [inspection slots](../examples/runtime-sampling.ink) example samples
four times. Each draw is independent, so a slot can appear more than once.

## Explicit environment and version

`%getenv(name)` reads a case-sensitive value from the supplied
`runtime.environment` map. Missing values expand to empty text.
The reader snapshots the map when expansion starts and uses only
those values. Supply at most 1,000 entries and 200,000 UTF-16
code units across all names and values. Names must be nonempty
and contain no NUL character.

`%version()` reports the Inkstick package version by default.
`runtime.version` supplies a separate frontend label for generated
text. The diagram's UML edition and the renderer version are independent.
[PlantUML Preprocessing](https://plantuml.com/preprocessing)

```sh
npm run examples -- runtime-context
node dist/cli.js compile examples/runtime-context.ink --env ROUTE=Express --runtime-version 1.2.3
```

The [pickup request](../examples/runtime-context.ink) uses an explicit
route with a default for missing input. Pass `--env` once per name,
or use `preprocess.runtime` for these options with MCP.
