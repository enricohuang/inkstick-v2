import { createMemoryIncludeResolver, preprocessText } from '@inkstick/core';

const source = `Desk -> Locker: Root %filename() from %dirpath()
!include shared/paths.ink`;
const include = createMemoryIncludeResolver({
  'dispatch/shared/paths.ink': 'Locker --> Desk: Module %filename() from %dirpath()',
});
const result = preprocessText(source, { sourceName: 'dispatch/main.ink', include });
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
console.log(result.value.source);
