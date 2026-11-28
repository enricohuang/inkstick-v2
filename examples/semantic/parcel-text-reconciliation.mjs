import { pathToFileURL } from 'node:url';
import { reconcileNativeUmlText, renderNativeSequenceView, serializeUmlWorkspaceJson } from '@inkstick/core';
import {
  parcelSequenceSource, parcelSequenceTextOptions, parcelSequenceTextView,
} from './parcel-native-sequence.mjs';

export function parcelTextReconciliation() {
  const { result: base, interaction } = parcelSequenceTextView();
  const revision = parcelSequenceSource.replace('"Register parcel" as request', '"Register tagged parcel" as intake');
  const bindings = [
    ['Interaction::intake', 'Interaction::request'],
    ['Interaction::send_intake', 'Interaction::send_request'],
    ['Interaction::receive_intake', 'Interaction::receive_request'],
  ].map(([alias, previous]) => ({ alias, previous }));
  const options = { ...parcelSequenceTextOptions, bindings };
  const result = reconcileNativeUmlText(revision, base, options);
  return { revision, base, result, interaction, options };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { result, interaction } = parcelTextReconciliation();
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(result.workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeSequenceView(result.workspace, 'intake', { interaction });
    process.stdout.write(image.svg);
  } else {
    console.log(JSON.stringify(result.reconciliation, null, 2));
  }
}
