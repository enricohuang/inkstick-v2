import {getUmlMetamodelCatalog,type SemanticUmlRelease} from './catalog.js';
import {immutableData} from './immutable.js';
import {SemanticDataError} from './resources.js';

/** A selected structural policy is separate from whole-version conformance/IO. */
export const implementedStructuralSemanticReleases=Object.freeze(['2.5','2.5.1'] as const);
export type StructuralSemanticRelease=typeof implementedStructuralSemanticReleases[number];
export interface NativeStructuralPolicy {
  readonly id:'native-selected-structural-25-251-v1';readonly umlVersion:StructuralSemanticRelease;
  readonly metamodelSourceSha256:string;
  readonly facets:readonly string[];
  readonly excludedChangedAreas:readonly string[];
  readonly openRequiredBindings:readonly string[];
  readonly fullModelValidation:false;readonly fullNativeVersionConformance:false;
}
export function hasNativeStructuralPolicy(version:string):version is StructuralSemanticRelease {
  return (implementedStructuralSemanticReleases as readonly string[]).includes(version);
}
const policies=new Map<StructuralSemanticRelease,NativeStructuralPolicy>();
export function getNativeStructuralPolicy(version:SemanticUmlRelease,code='native-semantic-policy-unavailable'):NativeStructuralPolicy {
  if(!hasNativeStructuralPolicy(version))throw new SemanticDataError([{severity:'error',category:'unsupported-capability',code,path:'/umlVersion',
    message:'The selected native structural policy for UML '+version+' is not implemented.',
    hint:'Use an explicitly implemented native policy;no release alias or semantic migration is applied.'}]);
  let policy=policies.get(version);
  if(!policy){
    const catalog=getUmlMetamodelCatalog(version);
    policy=immutableData({id:'native-selected-structural-25-251-v1',umlVersion:version,
      metamodelSourceSha256:catalog.sources.find(source=>source.name==='UML')!.sha256,
      facets: ['stored-properties', 'ownership', 'literal-multiplicity', 'reference-relations', 'association-ends', 'classifier-features'],
      excludedChangedAreas:['State/Vertex consistency/redefinition','OpaqueExpression behavior parameter restrictions','Transition containment'],
      openRequiredBindings:[],fullModelValidation:false,fullNativeVersionConformance:false});
    policies.set(version,policy);
  }
  return policy;
}
