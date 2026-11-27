import { NativeOwnershipRepository } from './native-repository.js';
import { NativeProfileApplicationIndex } from './profile-applications.js';
import { parseUmlModelJson, type UmlModelDocument } from './resources.js';

/** Opt in to profile semantics while retaining the shared canonical repository. */
export class NativeProfileRepository extends NativeOwnershipRepository {
  constructor(
    document: UmlModelDocument,
    options: NonNullable<ConstructorParameters<typeof NativeOwnershipRepository>[1]> & {
      readonly expandedProfiles?: boolean;
    } = {},
  ) {
    const parsed = parseUmlModelJson(document);
    super(
      {
        ...parsed,
        profileData: parsed.profileData ?? {
          version: options.expandedProfiles ? 2 : 1,
          bindings: [],
          instances: [],
        },
      },
      options,
    );
  }
  profiles(): NativeProfileApplicationIndex {
    return new NativeProfileApplicationIndex(this.snapshot(), {
      maxSteps: this.maxClassifierSteps,
      maxReferenceFacts: this.maxReferenceFacts,
    });
  }
}
