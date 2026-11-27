import { pathToFileURL } from 'node:url';
import { NativeActivityIndex } from '@inkstick/core';

export const parcelActivityUri = 'urn:example:parcel-activity';
export const parcelActivityRef = ref => ({ resource: parcelActivityUri, ref });
const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties = {}) => ({ id, metaclass, properties });

export function parcelActivityModel(umlVersion = '2.5.1') {
  return {
    format: 'inkstick.uml-model', version: 1, umlVersion,
    resources: [{
      uri: parcelActivityUri,
      elements: [
        record('dispatch', 'Package', { packagedElement: refs('sort', 'archive') }),
        record('sort', 'Activity', {
          name: ['Sort parcel'], node: refs('start', 'scan', 'finish'), edge: refs('begin', 'complete'),
        }),
        record('archive', 'Activity', { name: ['Archive parcel'], node: refs('archived') }),
        record('start', 'InitialNode'),
        record('scan', 'OpaqueAction', { name: ['Scan barcode'] }),
        record('finish', 'ActivityFinalNode'),
        record('archived', 'ActivityFinalNode'),
        record('begin', 'ControlFlow', { source: refs('start'), target: refs('scan') }),
        record('complete', 'ControlFlow', { source: refs('scan'), target: refs('finish') }),
      ],
    }],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelActivityModel();
  const result = process.argv.includes('--model')
    ? model
    : new NativeActivityIndex(model, { controlNodeChecks: true }).inspect();
  console.log(JSON.stringify(result, null, 2));
}
