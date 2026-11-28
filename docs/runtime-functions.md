# Preprocessing clock and calendar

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
