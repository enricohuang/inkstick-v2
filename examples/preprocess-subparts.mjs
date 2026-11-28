import { createMemoryIncludeResolver, preprocessText } from '@inkstick/core';

const include = createMemoryIncludeResolver({
  'workflow.ink': `class Dispatcher
!startsub review
class Reviewer
!endsub
class Archive`,
});
const command = process.argv[2] === 'all' ? '!include workflow.ink' : '!includesub workflow.ink!review';
const result = preprocessText(command, { include });
if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
console.log(result.value.source);
