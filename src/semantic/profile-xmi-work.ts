import { SemanticDataError, type UmlProfileIdentity } from './resources.js';

/** One codec-request counter; it never enters canonical model or XML data. */
export class NativeProfileXmiWork {
  #steps = 0;
  constructor(readonly maxSteps = 100000) {}
  get usedSteps(): number {
    return this.#steps;
  }
  readonly spend = (identity: UmlProfileIdentity): void => {
    if (++this.#steps > this.maxSteps)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'inconclusive',
          code: 'profile-xmi-work-budget',
          path: '/profileData',
          resourceUri: identity.resource,
          elementId: identity.ref,
          message: 'Expanded profile XML exhausted its shared semantic/mapping work limit.',
          hint: 'Increase maxProfileSteps or reduce the explicit input;no partial model or bundle was published.',
        },
      ]);
  };
}
export function profileXmiWork(expanded: boolean, option: unknown): NativeProfileXmiWork | undefined {
  if (option !== undefined && (!Number.isSafeInteger(option) || (option as number) < 1))
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'profile-xmi-work-option',
        path: '/options/maxProfileSteps',
        message: 'maxProfileSteps must be a positive safe integer.',
        hint: 'Use the explicit expanded-profile work option;XML byte/node/depth limits remain separate.',
      },
    ]);
  if (!expanded) {
    if (option !== undefined)
      throw new SemanticDataError([
        {
          severity: 'error',
          category: 'unsupported-capability',
          code: 'profile-xmi-work-requires-expanded',
          path: '/options/maxProfileSteps',
          message: 'This work option applies to expanded profile XML.',
          hint: 'Use a version2carrier for export or expandedProfiles:true for primary-only import.',
        },
      ]);
    return undefined;
  }
  return new NativeProfileXmiWork(option as number | undefined);
}
export function expandedProfileImport(option: unknown, preservedVersion: 2 | undefined): boolean {
  if (option !== undefined && typeof option !== 'boolean')
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'profile-xmi-mode-option',
        path: '/options/expandedProfiles',
        message: 'expandedProfiles must be a Boolean.',
        hint: 'Set true for expanded primary XML;omit it to retain flat defaults or the source-bound carrier policy.',
      },
    ]);
  if (option === false && preservedVersion === 2)
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'unsupported-capability',
        code: 'expanded-profile-import-disabled',
        path: '/options/expandedProfiles',
        message: 'Explicit flat import conflicts with this source-bound version2carrier.',
        hint: 'Use expandedProfiles:true or omit the option for exact source-bound restoration.',
      },
    ]);
  return option === true || preservedVersion === 2;
}

/** Request policy only;never inferred from native facts or XML preservation. */
export function completeProfileApplications(option: unknown): boolean {
  if (option !== undefined && typeof option !== 'boolean')
    throw new SemanticDataError([
      {
        severity: 'error',
        category: 'malformed-transport',
        code: 'profile-completion-option',
        path: '/options/completeApplications',
        message: 'completeApplications must be an explicit Boolean.',
        hint: 'Use true for required-application completeness;false or omission retains partial construction.',
      },
    ]);
  return option === true;
}
