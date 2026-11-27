import { readFileSync } from 'node:fs';
import { exportEclipseUml2Xmi, importEclipseUml2Xmi } from '@inkstick/core';

const model = readFileSync(new URL('./eclipse-uml2-library.model.json', import.meta.url), 'utf8');
const bundle = exportEclipseUml2Xmi(model);
if (process.argv.includes('--xml')) {
  process.stdout.write(bundle.resources[0].xml);
} else {
  const { profile, resources } = bundle;
  const imported = importEclipseUml2Xmi({ profile, resources });
  const title = imported.model.resources[0].elements.find(element => element.id === 'Title');
  console.log(`Restored UML ${imported.model.umlVersion}. Copy.title has type ${title.properties.type[0].ref}.`);
}
