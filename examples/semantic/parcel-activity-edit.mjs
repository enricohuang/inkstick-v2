import { NativeActivityWorkspaceRepository } from '@inkstick/core';
import { activity, activityViews, parcelActivityWorkspace } from './parcel-activity-view.mjs';
import { parcelActivityRef } from './parcel-activity-inspection.mjs';

const repository = new NativeActivityWorkspaceRepository(parcelActivityWorkspace(), { selections: activityViews });
const edit = repository.beginTransaction();
edit.model.renameElement(activity.resource, 'scan', 'Verify the carrier label');
edit.model.setRecordProperty(activity.resource, 'desk', 'node',
  ['start', 'fork', 'weigh', 'scan'].map(parcelActivityRef));
edit.model.setRecordProperty(activity.resource, 'sorting', 'node',
  ['join', 'finish'].map(parcelActivityRef));
edit.setOccurrenceParent('details', 'scan', 'desk');
edit.commit();

const detailed = repository.projections().views.find(view => view.viewId === 'details');
const scanner = detailed.nodes.find(node => node.element.ref === 'scan');
console.log(JSON.stringify({
  revision: repository.revision,
  label: detailed.diagram.nodes.find(node => node.id === scanner.presentationId).label,
  lane: scanner.lane.partition,
}, null, 2));
