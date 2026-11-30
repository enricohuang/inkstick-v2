import { checkGraphviz } from '@inkstick/core';

console.log(JSON.stringify(await checkGraphviz({executable:process.argv[2] ?? 'dot'}),null,2));
