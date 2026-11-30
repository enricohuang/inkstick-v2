import { checkSmetana } from '@inkstick/core';

const jar = process.argv[2];
if (!jar) throw new Error('Supply the path to a local PlantUML MIT runtime JAR.');
console.log(JSON.stringify(await checkSmetana({ jar }), null, 2));
