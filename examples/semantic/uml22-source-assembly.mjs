import { assembleUml22Metamodel } from '@inkstick/core';

const level = process.argv[2] ?? 'L1';
const result = assembleUml22Metamodel(level);
console.log(JSON.stringify({
  level: result.level,
  status: result.status,
  declarations: result.nodes.length,
  qualifiedOrigins: result.sourceToResult.length,
  sourceTypeReconstructions: result.sourceTypeReconstructions,
  pendingRules: [...new Set(result.pendingRequired.map(item => item.rule))],
}, null, 2));
