import { pathToFileURL } from 'node:url';
import { NativeTimingWorkspaceRepository } from '@inkstick/core';
import { interaction, lockerTimingViewWorkspace } from './locker-timing-view.mjs';

export const timingSelections = ['pickup-timing', 'audit-timing'].map(view => ({ view, interaction }));
export function lockerTimingViews() {
  const workspace = lockerTimingViewWorkspace();
  const audit = structuredClone(workspace.views[0]);
  audit.id = 'audit-timing';
  audit.title = 'Audit timing';
  audit.timingView.lifelineOrder.reverse();
  workspace.views.push(audit);
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repository = new NativeTimingWorkspaceRepository(lockerTimingViews(), { selections: timingSelections });
  const transaction = repository.beginTransaction();
  const changed = structuredClone(repository.bindings().view('audit-timing'));
  changed.timingView.samples.find(sample => sample.id === 'requestArrives').at = '9007199254740996.625';
  transaction.model.renameElement(interaction.resource, 'ResponseWindow', 'Receipt window');
  transaction.replaceView(changed).commit();
  console.log(JSON.stringify({
    revision: repository.revision,
    views: repository.projections().views.map(view => ({
      id: view.viewId, bound: view.constraints[0].label, elapsed: view.constraints[0].displayValue.text,
    })),
  }, null, 2));
}
