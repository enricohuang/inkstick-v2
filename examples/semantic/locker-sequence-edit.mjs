import { pathToFileURL } from 'node:url';
import { NativeSequenceWorkspaceRepository } from '@inkstick/core';
import { interaction, lockerSequenceWorkspace } from './locker-sequence-view.mjs';

export const selections = ['pickup', 'audit'].map(view => ({ view, interaction }));
export function lockerSequenceViews() {
  const workspace = lockerSequenceWorkspace();
  const reversed = structuredClone(workspace.views[0]);
  reversed.id = 'audit';
  reversed.title = 'Audit placement';
  reversed.interactionView.lifelineOrder.reverse();
  workspace.views.push(reversed);
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const repository = new NativeSequenceWorkspaceRepository(lockerSequenceViews(), { selections });
  const transaction = repository.beginTransaction();
  transaction.model.renameElement(interaction.resource, 'reply', 'door released');
  const audit = structuredClone(repository.bindings().view('audit'));
  audit.interactionView.lifelineOrder.reverse();
  transaction.replaceView(audit).commit();
  console.log(JSON.stringify({
    revision: repository.revision,
    views: repository.projections().views.map(view => ({
      id: view.viewId,
      reply: view.messages.find(item => item.element.ref === 'reply').native.name,
      lifelines: view.lifelines.map(item => item.element.ref),
    })),
  }, null, 2));
}
