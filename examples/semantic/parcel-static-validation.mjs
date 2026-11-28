import { pathToFileURL } from 'node:url';
import { inspectNativeStaticWorkspace, NativeValidatedWorkspaceRepository, prepareNativeStaticValidationArtifacts } from '@inkstick/core';
import { parcelOperationsWorkspace, selections } from './parcel-operations-workspace.mjs';

export const validationOptions = { selections, maxValidationSteps: 1000000 };

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = parcelOperationsWorkspace();
  const result = inspectNativeStaticWorkspace(workspace, validationOptions);
  if (process.argv.includes('--bundle')) {
    console.log(JSON.stringify(prepareNativeStaticValidationArtifacts(workspace, validationOptions), null, 2));
  } else if (process.argv.includes('--report')) {
    console.log(JSON.stringify(result, null, 2));
  } else if (result.status !== 'pass-selected-facets') {
    console.error(JSON.stringify(result, null, 2));
    process.exitCode = 1;
  } else {
    const repository = new NativeValidatedWorkspaceRepository(workspace, validationOptions);
    const transaction = repository.beginTransaction();
    transaction.model.renameElement(selections[1].stateMachine.resource, 'Unlocked', 'Available for pickup');
    transaction.commit();
    console.log(JSON.stringify({
      facets: result.facets, work: result.work, revision: repository.revision,
      views: repository.inspection().views.map(view => view.diagram.type),
    }, null, 2));
  }
}
