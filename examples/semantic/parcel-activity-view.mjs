import { pathToFileURL } from 'node:url';
import { prepareNativeActivityViewArtifacts, projectNativeActivityView, renderNativeActivityView } from '@inkstick/core';
import { parcelActivityModel, parcelActivityRef } from './parcel-activity-inspection.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
export const activity = parcelActivityRef('sort');
export const activityViews = ['details', 'overview'].map(view => ({ view, activity }));

export function parcelActivityWorkspace() {
  const model = parcelActivityModel();
  const { elements } = model.resources[0];
  const lookup = ref => elements.find(item => item.id === ref);
  const sort = lookup('sort');
  Object.assign(sort.properties, {
    node: refs('start', 'fork', 'scan', 'weigh', 'join', 'finish'),
    edge: refs('begin', 'routeScan', 'routeWeigh', 'scanned', 'weighed', 'complete'),
    group: refs('desk', 'sorting'),
  });
  lookup('begin').properties.target = refs('fork');
  lookup('complete').properties.source = refs('join');
  lookup('scan').properties.body = ['Check the carrier barcode'];
  lookup('scan').properties.language = ['plain text'];
  const flow = (id, source, target) =>
    record(id, 'ControlFlow', { source: refs(source), target: refs(target) });
  elements.push(
    record('fork', 'ForkNode', {}),
    record('weigh', 'OpaqueAction', { name: ['Weigh parcel'] }),
    record('join', 'JoinNode', {}),
    flow('routeScan', 'fork', 'scan'),
    flow('routeWeigh', 'fork', 'weigh'),
    flow('scanned', 'scan', 'join'),
    flow('weighed', 'weigh', 'join'),
    record('desk', 'ActivityPartition', { name: ['Depot'], node: refs('start', 'fork', 'weigh') }),
    record('sorting', 'ActivityPartition', {
      name: ['Sorting'], node: refs('scan', 'join', 'finish'), edge: refs('scanned'),
    }),
  );

  const occurrence = ref => ({ id: ref, element: parcelActivityRef(ref) });
  const visible = () => [...sort.properties.node, ...sort.properties.edge].map(({ ref }) => occurrence(ref));
  const lanes = ['desk', 'sorting'].map(occurrence);
  return {
    format: 'inkstick.uml-workspace', version: 1, model,
    views: [
      { id: 'overview', kind: 'activity', occurrences: visible() },
      { id: 'details', kind: 'activity', occurrences: [...lanes, ...visible()] },
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = parcelActivityWorkspace();
  const options = {
    activity, seed: 79, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
  };
  if (process.argv.includes('--svg')) {
    const result = await renderNativeActivityView(workspace, 'details', options);
    process.stdout.write(result.image.svg);
  } else {
    const result = process.argv.includes('--workspace') ? workspace
      : process.argv.includes('--bundle') ? await prepareNativeActivityViewArtifacts(workspace, 'details', options)
        : projectNativeActivityView(workspace, 'details', options);
    console.log(JSON.stringify(result, null, 2));
  }
}
