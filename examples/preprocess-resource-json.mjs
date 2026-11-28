import { createMemoryIncludeResolver, parseText } from '@inkstick/core';

const source = `!$manifest = %load_json("routes.json")
class Dispatch
json "Routes" as Manifest $manifest
Dispatch --> Manifest : approves $manifest.status`;
const include = createMemoryIncludeResolver({
  'dispatch/routes.json': '{"status":"in review","status":"ready","batch":90071992547409937}',
});
const model = parseText(source, { sourceName: 'dispatch/main.ink', include });
console.log(JSON.stringify(model, null, 2));
