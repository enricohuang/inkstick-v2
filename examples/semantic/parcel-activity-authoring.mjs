import { pathToFileURL } from 'node:url';
import {
  buildNativeUmlWorkspace, projectNativeActivityView, renderNativeActivityView, serializeUmlWorkspaceJson,
} from '@inkstick/core';

export function parcelActivityDeclarations() {
  const nodes = [
    { kind: 'initial', alias: 'start' },
    { kind: 'opaque-action', alias: 'scan', name: 'Scan label', body: ['Read the parcel barcode'],
      languages: ['plain text'], outputs: [{ alias: 'label', name: 'Scanned label', type: 'Label', isUnique: false }] },
    { kind: 'decision', alias: 'accept', name: 'Label legible?' },
    { kind: 'opaque-action', alias: 'store', name: 'Record parcel', inputs: [
      { alias: 'label', name: 'Label to record', type: 'Label', isUnique: false },
    ] },
    { kind: 'flow-final', alias: 'discard' },
    { kind: 'activity-final', alias: 'finish' },
  ];
  const flows = [
    { kind: 'control-flow', alias: 'queue', sourceNode: 'start', targetNode: 'scan' },
    { kind: 'control-flow', alias: 'check', sourceNode: 'scan', targetNode: 'accept' },
    { kind: 'control-flow', alias: 'accepted', sourceNode: 'accept', targetNode: 'store',
      guard: { kind: 'Opaque', body: ['barcode readable'], languages: ['plain text'] } },
    { kind: 'control-flow', alias: 'rejected', sourceNode: 'accept', targetNode: 'discard',
      guard: { kind: 'Opaque', body: ['barcode unreadable'], languages: ['plain text'] } },
    { kind: 'control-flow', alias: 'done', sourceNode: 'store', targetNode: 'finish' },
    { kind: 'object-flow', alias: 'transfer', sourceNode: 'Intake::scan::label', targetNode: 'Intake::store::label' },
  ];
  const partitions = [
    { alias: 'desk', name: 'Pickup desk', nodes: ['start', 'scan', 'accept', 'discard'], edges: ['queue', 'check'] },
    { alias: 'records', name: 'Parcel records', nodes: ['store', 'finish'], edges: ['done'] },
  ];
  return {
    umlVersion: '2.5.1', resource: 'urn:example:parcel-activity-authoring',
    declarations: [
      { kind: 'class', alias: 'Label', name: 'Parcel label' },
      { kind: 'activity', alias: 'Intake', name: 'Parcel intake', nodes, flows, partitions },
    ],
    views: [{
      id: 'intake', kind: 'activity', title: 'Parcel intake',
      occurrences: [...partitions, ...nodes, ...flows].map(({ alias }) => ({
        alias, element: 'Intake::' + alias,
      })).concat([
        { alias: 'scan-label', element: 'Intake::scan::label' },
        { alias: 'stored-label', element: 'Intake::store::label' },
      ]),
    }],
  };
}

export function parcelActivityAuthoringView() {
  const { workspace, aliases } = buildNativeUmlWorkspace(parcelActivityDeclarations());
  return { workspace, activity: aliases.find(row => row.alias === 'Intake').element };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { workspace, activity } = parcelActivityAuthoringView();
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeActivityView(workspace, 'intake', { activity, renderer });
    process.stdout.write(image.svg);
  } else {
    const { relationships } = projectNativeActivityView(workspace, 'intake', { activity });
    console.log(JSON.stringify(relationships, null, 2));
  }
}
