import { pathToFileURL } from 'node:url';
import { NativeStaticWorkspaceRepository, projectNativeStaticViews } from '@inkstick/core';
import { activity, parcelActivityWorkspace } from './parcel-activity-view.mjs';
import { lockerStateWorkspace, stateMachine } from './locker-state-machine.mjs';
import { interaction, lockerSequenceWorkspace } from './locker-sequence-view.mjs';
import { lockerTimingViewWorkspace } from './locker-timing-view.mjs';

const timingResource = 'urn:example:locker-timing';
export const selections = [
  { kind: 'activity', view: 'details', activity },
  { kind: 'state', view: 'locker', stateMachine },
  { kind: 'sequence', view: 'pickup', interaction },
  { kind: 'timing', view: 'pickup-timing', interaction: { ...interaction, resource: timingResource } },
];

export function parcelOperationsWorkspace() {
  const activityWorkspace = parcelActivityWorkspace();
  const stateWorkspace = lockerStateWorkspace();
  const sequence = lockerSequenceWorkspace();
  // Give the Timing instance a distinct resource while preserving the
  // resource-qualified references in its authored view.
  const timing = JSON.parse(JSON.stringify(lockerTimingViewWorkspace(), (key, value) =>
    (key === 'resource' || key === 'uri') && value === interaction.resource ? timingResource : value));
  return {
    format: 'inkstick.uml-workspace', version: 1,
    model: {
      format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
      resources: [activityWorkspace, stateWorkspace, sequence, timing].flatMap(workspace => workspace.model.resources),
    },
    views: [
      activityWorkspace.views.find(view => view.id === 'details'),
      stateWorkspace.views.find(view => view.id === 'locker'),
      ...sequence.views, ...timing.views,
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = parcelOperationsWorkspace();
  if (process.argv.includes('--workspace')) {
    console.log(JSON.stringify(workspace, null, 2));
  } else if (process.argv.includes('--edit')) {
    const repository = new NativeStaticWorkspaceRepository(workspace, { selections });
    const edit = repository.beginTransaction();
    edit.model.renameElement(stateMachine.resource, 'Unlocked', 'Pickup available');
    edit.model.renameElement(interaction.resource, 'reply', 'ready for pickup');
    edit.commit();
    console.log(JSON.stringify({
      revision: repository.revision,
      views: repository.projections().views.map(view => ({ id: view.viewId, kind: view.diagram.type })),
    }, null, 2));
  } else {
    const set = projectNativeStaticViews(workspace, { selections });
    console.log(JSON.stringify({ views: set.views.map(view => ({ id: view.viewId, kind: view.diagram.type })), work: set.work }, null, 2));
  }
}
