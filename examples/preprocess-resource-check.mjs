import { createMemoryIncludeResolver, preprocessText } from '@inkstick/core';

const source = `class Dispatch
!if %file_exists("routes.json")
class ExpressLane
Dispatch --> ExpressLane : route available
!else
class ManualQueue
Dispatch --> ManualQueue : assign a route
!endif`;
const include = createMemoryIncludeResolver({ 'handoff/routes.json': '{"route":"express"}' });
const result = preprocessText(source, { sourceName: 'handoff/dispatch.ink', include });
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
console.log(result.value.source);
