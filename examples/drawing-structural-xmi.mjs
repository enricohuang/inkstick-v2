import { pathToFileURL } from 'node:url';
import { diagram, exportXmi } from '@inkstick/core';
import { legacyImplementation } from './legacy-implementation.mjs';

export function dispatchDeployment() {
  return diagram('deployment', { title: 'Dispatch service deployment' })
    .device('host', 'Dispatch host')
    .within('host', builder => builder.node('execution-environment', 'runtime', 'Dispatch runtime'))
    .component('dispatch', 'Dispatch service')
    .artifact('bundle', 'dispatch.zip')
    .deploy('bundle', 'runtime', { id: 'delivery' })
    .implementArtifact('bundle', 'dispatch', { id: 'embodiment' });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const legacy = process.argv.includes('--argo');
  process.stdout.write(exportXmi(legacy ? legacyImplementation() : dispatchDeployment(), {
    dialect: legacy ? 'argo' : 'star',
  }).xml);
}
