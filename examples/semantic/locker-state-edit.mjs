import { NativeStateWorkspaceRepository } from '@inkstick/core';
import { lockerStateWorkspace, stateMachine } from './locker-state-machine.mjs';

const selections = ['locker', 'side-view'].map(view => ({ view, stateMachine }));
const repository = new NativeStateWorkspaceRepository(lockerStateWorkspace(), { selections });
const edit = repository.beginTransaction();
edit.model.renameElement(stateMachine.resource, 'Unlocked', 'Parcel ready');
edit.model.renameElement(stateMachine.resource, 'accepted', 'scan accepted');
edit.commit();
console.log(JSON.stringify({
  revision: repository.revision,
  views: repository.projections().views.map(({ viewId, diagram, transitions }) => ({
    viewId,
    state: diagram.nodes.find(node => node.label === 'Parcel ready').label,
    transition: transitions.find(item => item.identity.ref === 'open').captions.text,
  })),
}, null, 2));
