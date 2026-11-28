import { pathToFileURL } from 'node:url';
import { authorNativeUmlRequest, serializeUmlWorkspaceJson } from '@inkstick/core';
import { parcelSequenceSource, parcelSequenceTextOptions } from './parcel-native-sequence.mjs';

export function parcelAuthoringRequest() {
  return {
    format: 'inkstick.native-uml-authoring',
    version: 1,
    operation: 'compile-text',
    text: parcelSequenceSource,
    options: parcelSequenceTextOptions,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const request = parcelAuthoringRequest();
  if (process.argv.includes('--request')) {
    console.log(JSON.stringify(request, null, 2));
  } else {
    const result = authorNativeUmlRequest(request);
    if (process.argv.includes('--workspace')) {
      process.stdout.write(serializeUmlWorkspaceJson(result.workspace));
    } else {
      console.log(JSON.stringify(result, null, 2));
    }
  }
}
