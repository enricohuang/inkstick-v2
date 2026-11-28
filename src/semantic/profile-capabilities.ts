import { immutableData } from './immutable.js';
import { nativeExpandedProfileTargets } from './expanded-profile-library.js';
import { nativeXmiProfileInfo } from './xmi-types.js';

const guide = 'docs/semantic-resources.md';
const profileGuide = guide + '#native-profile-declarations';

/**
 * UML 2.5.1 §12.3 supplies the Profile model and the normative
 * metamodel and primitive artifacts supply its native identities.
 * The XMI PTC source has a separate MOF 2.4.2 mapping dependency.
 */
export const nativeProfileSources = immutableData([
  { id: 'UML251', url: 'https://www.omg.org/spec/UML/2.5.1/PDF',
    sha256: '416b57e1933780eb48bd60fe513e031da220c28a521bdd334a366bebc78a463e' },
  { id: 'MOF25', url: 'https://www.omg.org/spec/MOF/2.5/PDF',
    sha256: '5bf06a685f912ab71605aea594359eea7e1f4c000ce5b93a9e60281d88e1bac6' },
  { id: 'XML1', url: 'https://www.omg.org/spec/UML/20161101/UML.xmi',
    sha256: 'e8166c91f51b8a0c015a90101b83d2249d03252e9f9a500a6511654347804f21' },
  { id: 'XML2', url: 'https://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi',
    sha256: '8a2c3944bc4760303350d1220a2bfffcbe75883a343e0d77548904838d3c3347' },
  { id: 'XMI25-ptc-2014-09-21', url: nativeXmiProfileInfo.sourceUrl, sha256: nativeXmiProfileInfo.sourceSha256 },
  { id: 'MOF242', url: 'https://www.omg.org/spec/MOF/2.4.2/PDF',
    sha256: 'd6256d16ec38d83bd555c99304a2ffb444bf8d0abf285c54e5aaeef3f7ac1de3' },
] as const);

const capabilities = immutableData({
  version: 1,
  nativeVersion: '2.5.1',
  contract: 'inkstick-modern-uml-product-v1',
  supportedSubset: 'flat public concrete profile definitions; one optional Class or Property extension per stereotype',
  operations: {
    define: true, inspectDefinitions: true, applyProfile: true, applyStereotype: true, typedValues: true,
    profileAwareEdits: true, primaryProfileXmi: true, sharedModelCaptions: true, agentProfileEdits: true,
  },
  authoring: {
    format: 'inkstick.uml-model', version: 1, defineSdk: 'createNativeUmlProfile',
    librariesSdk: 'nativeProfileLibraries', inspectSdk: 'NativeProfileIndex', reference: profileGuide,
    editSdk: 'editNativeProfiles', editCli: 'semantic-profile-edit',
    editMcp: 'inkstick_semantic_inspect.profileEdits', editSchema: 'schema/profile-edit-v1.json',
    workflowReference: profileGuide,
  },
  targetInterchange: { ...nativeXmiProfileInfo, formalEditionClaim: false, fullInterchangeConformance: false },
  sources: nativeProfileSources,
  clarifications: {
    usedOverlays: [], strictOriginalSources: true,
    guessedPropertyClassifierRepair: false, openTicketIsAdoptedErrata: false,
  },
  unsupportedFamiliesScope: 'Default version1 admission;expandedProfiles discloses the explicit version2 subset.',
  unsupportedFamilies: [
    'stereotype inheritance', 'abstract stereotypes', 'multiple extensions per stereotype', 'required extensions',
    'extension targets other than Class/Property', 'nested/imported profiles',
    'implicit ancestor-package profile applicability', 'strict profile filtering', 'profile-defined ordinary Classes',
    'profile-defined structured DataTypes', 'profile-defined Associations', 'composite tag values',
    'stereotype-valued tags', 'tag references to other metaclasses', 'non-literal/reference/expression defaults',
    'profile revision migration', 'executable constraints/operations/behaviors', 'icons/custom profile glyphs',
  ],
  expandedProfiles: {
    carrierVersion: 2, definitionOption: 'expandedProfiles', librariesSdk: 'nativeExpandedProfileLibraries',
    stereotypeInheritance: true, abstractDefinitions: true, directAbstractInstances: false,
    inheritedTypedTags: true, referenceTagTargets: nativeExpandedProfileTargets, inheritedDefaults: true,
    // UML 2.5.1 §12.4.9.6 allows one active base Property at a time.
    actualBaseProperties: true, targets: nativeExpandedProfileTargets,
    multipleExtensionDefinitions: true, activeBasePropertiesPerInstance: 1,
    scope: 'explicit nearest/ancestor Package;non-strict', ancestorPackageScope: true,
    primaryInstanceXml: true, primaryImportOption: 'expandedProfiles',
    xmlWorkLimit: { option: 'maxProfileSteps', default: 100000, sharedSemanticMapping: true },
    requiredExtensions: true, completeXmlOption: 'completeApplications', completeCliFlag: '--complete-profiles',
    completeEditRequestOption: 'completeApplications', requiredDefinitionQuery: true,
    completeApplicationOption: 'completeApplications', completeTransactionOption: 'completeProfileApplications',
    importedScope: true, importVisibility: 'expanded-declared-qualified',
    stereotypeScopeSdk: 'NativeProfileIndex.stereotypeInScope', strictNamespaceQueriesUnchanged: true,
    behavioralCaptionOption: 'profileDisplay', captionFamilies: ['class', 'activity', 'state', 'sequence', 'timing'],
    captionTargets: nativeExpandedProfileTargets, reference: profileGuide,
  },
  fullModelValidation: false,
  fullUmlConformance: false,
  fullProfileConformance: false,
  claimLimit: 'Profile definitions, typed tags, scope and identity applications, transactional edits, primary XML and finite native Class, Activity, State, Sequence and Timing captions. SDK, CLI and MCP share immutable edit requests.',
} as const);

export function getNativeProfileCapabilities() {
  return capabilities;
}
