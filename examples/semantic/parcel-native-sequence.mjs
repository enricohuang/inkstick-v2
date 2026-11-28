import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import {
  compileNativeUmlText, projectNativeSequenceView, renderNativeSequenceView, serializeUmlWorkspaceJson,
} from '@inkstick/core';

export const parcelSequenceSource = readFileSync(new URL('parcel-native-sequence.puml', import.meta.url), 'utf8');
export const parcelSequenceTextOptions = {
  umlVersion: '2.5.1', kind: 'sequence', resource: 'urn:example:parcel-native-sequence',
  viewId: 'intake', name: 'Parcel intake', sourceName: 'parcel-native-sequence.puml',
};

export function parcelSequenceTextView() {
  const result = compileNativeUmlText(parcelSequenceSource, parcelSequenceTextOptions);
  return { result, interaction: result.aliases.find(row => row.metaclass === 'Interaction').element };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { result: { workspace }, interaction } = parcelSequenceTextView();
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeSequenceView(workspace, 'intake', { interaction, renderer });
    process.stdout.write(image.svg);
  } else {
    const view = projectNativeSequenceView(workspace, 'intake', { interaction });
    console.log(JSON.stringify(view.messages.map(message => message.native), null, 2));
  }
}
