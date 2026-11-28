import { pathToFileURL } from 'node:url';
import {
  buildNativeUmlWorkspace, projectNativeClassView, renderNativeClassView,
} from '@inkstick/core';
import { lockerAuthoringDeclarations } from './locker-authoring.mjs';

export function lockerTemplateDeclarations() {
  const input = lockerAuthoringDeclarations();
  input.declarations[0].declarations.push(
    {
      kind: 'class', alias: 'Tray', name: 'Pickup tray',
      attributes: [{ alias: 'payload', name: 'payload', type: 'Pickup::Tray::signature::T::type' }],
      template: {
        alias: 'signature', parameters: [
          {
            alias: 'T', element: { kind: 'class', alias: 'type', name: 'T' },
            allowSubstitutable: false, default: 'Parcel',
          },
          {
            kind: 'value', alias: 'N',
            element: { alias: 'value', name: 'capacity', literal: { kind: 'Integer', type: 'Integer', value: '0' } },
            default: { kind: 'Integer', type: 'Integer', value: '42' },
          },
        ],
      },
    },
    { kind: 'class', alias: 'Parcel', name: 'Parcel' },
    { kind: 'class', alias: 'TrayForParcel', name: 'Parcel tray' },
    {
      kind: 'template-binding', alias: 'binding', bound: 'TrayForParcel', signature: 'Pickup::Tray::signature',
      substitutions: [{ alias: 'content', formal: 'Pickup::Tray::signature::T', actual: 'Parcel' }],
    },
  );
  input.views.push({
    id: 'trays', kind: 'class', title: 'Pickup tray templates',
    occurrences: [
      { alias: 'generic', element: 'Pickup::Tray' },
      { alias: 'parcelTray', element: 'Pickup::TrayForParcel' },
      { alias: 'parcel', element: 'Pickup::Parcel' },
    ],
  });
  return input;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { workspace } = buildNativeUmlWorkspace(lockerTemplateDeclarations());
  const options = { showTemplates: true };
  if (process.argv.includes('--workspace')) {
    console.log(JSON.stringify(workspace, null, 2));
  } else if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeClassView(workspace, 'trays', { ...options, renderer });
    process.stdout.write(image.svg);
  } else {
    const { diagram } = projectNativeClassView(workspace, 'trays', options);
    for (const node of diagram.nodes) console.log(node.label, node.templateParameters ?? []);
  }
}
