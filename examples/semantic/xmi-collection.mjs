import { readFileSync } from 'node:fs';
import { exportNativeXmi, importNativeXmi, nativeXmiProfile } from '../../dist/index.js';

const model = JSON.parse(readFileSync(new URL('./xmi-collection.model.json', import.meta.url), 'utf8'));
const bundle = exportNativeXmi(model, { profile: nativeXmiProfile });

if (process.argv.includes('--bundle')) {
  console.log(JSON.stringify(bundle, null, 2));
} else {
  const restored = importNativeXmi(bundle);
  const volume = restored.model.resources[0].elements.find(({ id }) => id === 'volume');
  const { resource, ref } = volume.properties.type[0];
  console.log(`${volume.id} has type ${ref} in ${resource}`);
}
