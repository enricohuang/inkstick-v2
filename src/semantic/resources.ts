import {z} from 'zod';
import {semanticUmlReleases,type SemanticUmlRelease} from './catalog.js';
import {immutableData} from './immutable.js';
import { JsonReadError, readJsonWith } from '../json-reader.js';

export type SemanticDiagnosticCategory='malformed-transport'|'invalid-model'|'unsupported-capability'|'unresolved-resource'|'semantic-variation'|'migration-loss'|'inconclusive'|'edit-conflict';
export interface SemanticDiagnostic {
  readonly severity:'error'|'warning';
  readonly category:SemanticDiagnosticCategory;
  readonly code:string;
  readonly message:string;
  readonly hint:string;
  /** RFC6901 JSON pointer; empty string denotes the document itself. */
  readonly path:string;
  readonly resourceUri?:string;
  readonly elementId?:string;
  /** Exact related semantic identities,when a rule depends on another element. */
  readonly relatedElements?:readonly {readonly resource:string;readonly ref:string}[];
  readonly source?:{readonly name?:string;readonly offset?:number;readonly line?:number;readonly column?:number};
}
export class SemanticDataError extends Error {
  readonly diagnostics:readonly SemanticDiagnostic[];
  constructor(diagnostics:readonly SemanticDiagnostic[]){
    super(diagnostics.map(d=>d.message).join('\n'));this.name='SemanticDataError';
    this.diagnostics=immutableData([...diagnostics]);
  }
}
export interface UmlModelReference {readonly ref:string;readonly resource?:string;}
export type UmlModelAtom=string|boolean|UmlModelReference|{readonly integer:string}|{readonly real:string}|{readonly unlimited:'*'};
export interface UmlModelElement {
  readonly id:string;
  readonly metaclass:string;
  readonly properties:Readonly<Record<string,readonly UmlModelAtom[]>>;
}
export interface UmlModelResource {readonly uri:string;readonly elements:readonly UmlModelElement[];}
export interface UmlProfileIdentity {readonly resource:string;readonly ref:string;}
export interface UmlProfileBinding {readonly application:UmlProfileIdentity;readonly profile:UmlProfileIdentity;readonly definitionHash:string;}
/** An instance of a profile classifier, not an additional native UML metaclass. */
export interface UmlStereotypeApplication {
  readonly id:string;readonly resource:string;readonly profile:UmlProfileIdentity;readonly definitionHash:string;
  readonly stereotype:UmlProfileIdentity;readonly base:UmlProfileIdentity;
  /**
   * The expanded carrier identifies the selected base property by resource
   * and ID. UML 2.5.1 §12.4.9.5 limits an application to one active role.
   * The native validator checks that rule after the carrier is admitted.
   */
  readonly baseProperties?:readonly UmlProfileIdentity[];
  readonly values:readonly {readonly property:UmlProfileIdentity;readonly values:readonly UmlModelAtom[]}[];
}
export interface UmlProfileData {readonly version:1|2;readonly bindings:readonly UmlProfileBinding[];readonly instances:readonly UmlStereotypeApplication[];}
/** Canonical transport shape, not proof of native model well-formedness. */
export interface UmlModelDocument {
  readonly format:'inkstick.uml-model';readonly version:1;readonly umlVersion:SemanticUmlRelease;
  readonly resources:readonly UmlModelResource[];
  readonly profileData?:UmlProfileData;
}

export const semanticResourceUriSchema=z.string().min(1).refine(v=>/^[a-z][a-z\d+.-]*:[^\s]+$/i.test(v),'Use a nonempty absolute resource URI,for example urn:example:model.');
const absoluteUri=semanticResourceUriSchema;
export const semanticReferenceSchema=z.object({ref:z.string().min(1),resource:absoluteUri.optional()}).strict();
const referenceSchema=semanticReferenceSchema;
const integerSchema=z.object({integer:z.string().regex(/^[+-]?\d+$/,'Use a signed decimal integer string.')}).strict().transform(v=>({integer:BigInt(v.integer).toString()}));
const realSchema=z.object({real:z.string().regex(/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/,'Use an exact decimal/exponent string,not NaN or Infinity.')}).strict();
const atomSchema=z.union([z.string(),z.boolean(),referenceSchema,integerSchema,realSchema,z.object({unlimited:z.literal('*')}).strict()]);
/** Shared passive scalar/reference transport;diagram data adds an explicit wrapper. */
export const semanticAtomSchema=atomSchema;
// Validate entries explicitly: the dependency's generic record parser drops
// __proto__. Profile property names are data and must survive unchanged.
const propertiesSchema=z.unknown().transform((value,ctx):Record<string,UmlModelAtom[]>=>{
  if(!value||typeof value!=='object'||Array.isArray(value)||(Object.getPrototypeOf(value)!==Object.prototype&&Object.getPrototypeOf(value)!==null)){
    ctx.addIssue({code:'custom',message:'Properties must be an object mapping names to atom arrays.'});return {};
  }
  const entries:[string,UmlModelAtom[]][]=[];
  for(const[key,descriptor]of Object.entries(Object.getOwnPropertyDescriptors(value))){
    if(!descriptor.enumerable)continue;
    if(!('value'in descriptor)){
      ctx.addIssue({code:'custom',path:[key],message:'Property data cannot contain executable getters or setters.'});continue;
    }
    const parsed=z.array(atomSchema).safeParse(descriptor.value);
    if(!parsed.success)for(const issue of parsed.error.issues)ctx.addIssue({code:'custom',path:[key,...issue.path],message:issue.message});
    else entries.push([key,parsed.data]);
  }
  return Object.fromEntries(entries);
});
const elementSchema=z.object({id:z.string().min(1),metaclass:z.string().min(1),properties:propertiesSchema}).strict();
const resourceSchema=z.object({uri:absoluteUri,elements:z.array(elementSchema)}).strict();
const profileIdentitySchema=z.object({ref:z.string().min(1),resource:absoluteUri}).strict();
const definitionHashSchema=z.string().regex(/^[0-9a-f]{64}$/);
const profileBindingsSchema=z.array(z.object({application:profileIdentitySchema,profile:profileIdentitySchema,definitionHash:definitionHashSchema}).strict());
const stereotypeFields={id:z.string().min(1),resource:absoluteUri,profile:profileIdentitySchema,definitionHash:definitionHashSchema,stereotype:profileIdentitySchema,base:profileIdentitySchema,values:z.array(z.object({property:profileIdentitySchema,values:z.array(atomSchema)}).strict())};
const profileDataSchema=z.discriminatedUnion('version',[
  z.object({version:z.literal(1),bindings:profileBindingsSchema,instances:z.array(z.object(stereotypeFields).strict())}).strict(),
  z.object({version:z.literal(2),bindings:profileBindingsSchema,instances:z.array(z.object({...stereotypeFields,baseProperties:z.array(profileIdentitySchema).min(1)}).strict())}).strict(),
]);
const documentSchema=z.object({format:z.literal('inkstick.uml-model'),version:z.literal(1),umlVersion:z.enum(semanticUmlReleases),resources:z.array(resourceSchema),profileData:profileDataSchema.optional()}).strict();
// RFC 6901 §3 escapes tilde before slash so literal property names round-trip.
const escapePointer = (part: string | number) => String(part).replaceAll('~', '~0').replaceAll('/', '~1');
const pointer=(parts:readonly (string|number)[])=>parts.length?'/'+parts.map(escapePointer).join('/'):'';
const fail=(code:string,message:string,path:string,hint:string,category:SemanticDiagnosticCategory='malformed-transport',extra:Partial<SemanticDiagnostic>={}):SemanticDiagnostic=>({severity:'error',category,code,message,path,hint,...extra});

/** Shared passive JSON reader,including original physical syntax diagnostics. */
export function readSemanticJson(input:unknown,options:{readonly sourceName?:string}={}):unknown {
  if(typeof input==='string'){
    try{return JSON.parse(input);}
    catch(error){
      let message=error instanceof Error?error.message:'Invalid JSON.';
      const position=/position (\d+)/i.exec(message);
      let offset=position?Number(position[1]):undefined;
      if(offset===undefined){
        try{
          const read=readJsonWith<undefined>(input,0,{string:()=>undefined,number:()=>undefined,literal:()=>undefined,array:()=>undefined,object:()=>undefined});
          if(!/^[ \t\r\n]*$/.test(input.slice(read.end)))offset=read.end;
        }catch(located){
          // The existing lexer has diagnostic work limits. A limit is not the
          // physical syntax error;retain an unknown position in that case.
          if(located instanceof JsonReadError && !located.workLimit){offset=located.offset;message=located.message;}
        }
      }
      const prefix=offset===undefined?undefined:input.slice(0,offset);
      const rows=prefix?.split(/\r\n|\n|\r/);
      const line=rows?.length;
      const column=rows===undefined?undefined:rows.at(-1)!.length+1;
      throw new SemanticDataError([fail('json-syntax',message,'','Fix the JSON syntax;semantic model rules have not been evaluated.','malformed-transport',{source:{name:options.sourceName,offset,line,column}})]);
    }
  }
  return input;
}

/** Pure transport admission only. Native validation/interpretation is separate. */
export function parseUmlModelJson(input:unknown,options:{readonly sourceName?:string}={}):UmlModelDocument {
  const value=readSemanticJson(input,options);
  if(value&&typeof value==='object'&&'profileData'in value&&value.profileData&&typeof value.profileData==='object'&&'version'in value.profileData&&![1,2].includes(value.profileData.version as number)){
    throw new SemanticDataError([fail('profile-carrier-version','Unsupported profileData carrier version.','/profileData/version','Use documented profileData version1(flat) or2(expanded);no reinterpretation or silent migration is performed.','unsupported-capability')]);
  }
  if(value&&typeof value==='object'&&'umlVersion'in value&&typeof value.umlVersion==='string'&&!(semanticUmlReleases as readonly string[]).includes(value.umlVersion)){
    throw new SemanticDataError([fail('unsupported-uml-release',`UML release '${value.umlVersion}' is outside the selected semantic program.`,'/umlVersion','Select an exact supported program release;no fallback or version alias is applied.','unsupported-capability')]);
  }
  const result=documentSchema.safeParse(value);
  if(!result.success){
    throw new SemanticDataError(result.error.issues.map(issue=>fail('resource-json-shape',issue.message,pointer(issue.path as (string|number)[]),'Use the versioned resource shape;property values are arrays of strings,booleans,exact numeric atoms or references. Native model validity is checked separately.')));
  }
  const diagnostics:SemanticDiagnostic[]=[],uris=new Set<string>(),nativeIds=new Set<string>();
  for(const[ri,resource]of result.data.resources.entries()){
    if(uris.has(resource.uri))diagnostics.push(fail('duplicate-resource',`Resource URI '${resource.uri}' is repeated.`,pointer(['resources',ri,'uri']),'Give each resource one unique identity;use references to share its elements.','malformed-transport',{resourceUri:resource.uri}));
    uris.add(resource.uri);
    const ids=new Set<string>();
    for(const[ei,element]of resource.elements.entries()){
      if(ids.has(element.id))diagnostics.push(fail('duplicate-element-id',`Element ID '${element.id}' is repeated in '${resource.uri}'.`,pointer(['resources',ri,'elements',ei,'id']),'IDs must be unique within a resource;renaming an element does not require changing its ID.','malformed-transport',{resourceUri:resource.uri,elementId:element.id}));
      ids.add(element.id);
      nativeIds.add(JSON.stringify([resource.uri,element.id]));
    }
  }
  const instanceIds=new Set<string>();
  for(const[i,instance]of (result.data.profileData?.instances??[]).entries()){
    const identity=JSON.stringify([instance.resource,instance.id]);
    if(instanceIds.has(identity)||nativeIds.has(identity))diagnostics.push(fail('duplicate-stereotype-id','Stereotype instance identity collides with another instance or native element.',`/profileData/instances/${i}/id`,'Use a unique resource-local ID; stereotype instances do not replace native model elements.','invalid-model',{resourceUri:instance.resource,elementId:instance.id}));
    instanceIds.add(identity);
  }
  if(diagnostics.length)throw new SemanticDataError(diagnostics);
  return immutableData(result.data);
}

export function serializeUmlModelJson(document:UmlModelDocument):string {
  return JSON.stringify(parseUmlModelJson(document),null,2)+'\n';
}

export interface SemanticReferenceUse {
  readonly reference:UmlModelReference;readonly resourceUri:string;readonly elementId:string;
  readonly property:string;readonly valueIndex:number;readonly path:string;
  readonly relatedElements?:readonly UmlProfileIdentity[];
  /** Carrier links are not native UML metaclass properties. */
  readonly origin?:'profile-data';
}
export type SemanticReferenceResolution=
 |{readonly ok:true;readonly target:{readonly resource:string;readonly ref:string};readonly resource:UmlModelResource;readonly element:UmlModelElement}
 |{readonly ok:false;readonly diagnostic:SemanticDiagnostic};

/** Explicit identity lookup, with no network IO or inference from names/layout. */
export class SemanticReferenceIndex {
  readonly document:UmlModelDocument;
  #resources=new Map<string,UmlModelResource>();
  #elements=new Map<string,Map<string,UmlModelElement>>();
  constructor(document:UmlModelDocument){
    this.document=parseUmlModelJson(document);
    for(const resource of this.document.resources){
      this.#resources.set(resource.uri,resource);
      this.#elements.set(resource.uri,new Map(resource.elements.map(e=>[e.id,e])));
    }
    Object.freeze(this);
  }
  resolve(reference:UmlModelReference,fromResourceUri?:string,origin?:{readonly path:string;readonly elementId?:string}):SemanticReferenceResolution{
    const parsed=referenceSchema.safeParse(reference);
    const path=origin?.path??'';
    if(!parsed.success)return immutableData({ok:false,diagnostic:fail('malformed-reference','A reference requires a nonempty ref ID and optional absolute resource URI.',path,'Use {ref:elementId,resource:resourceUri};omit resource only for a local reference.')});
    const uri=parsed.data.resource??fromResourceUri;
    if(!uri)return immutableData({ok:false,diagnostic:fail('reference-context-required','A local reference has no containing resource context.',path,'Supply the containing resource URI or an explicit resource on the reference.','unresolved-resource')});
    const resource=this.#resources.get(uri);
    if(!resource)return immutableData({ok:false,diagnostic:fail('resource-unavailable',`Resource '${uri}' is not loaded.`,path,'Supply that resource through the explicit resource set;it is not fetched automatically.','unresolved-resource',{resourceUri:uri,elementId:origin?.elementId})});
    const element=this.#elements.get(uri)?.get(parsed.data.ref);
    if(!element)return immutableData({ok:false,diagnostic:fail('element-unresolved',`Resource '${uri}' has no element '${parsed.data.ref}'.`,path,'Correct the target identity or load the missing element;labels do not establish reference targets.','unresolved-resource',{resourceUri:uri,elementId:parsed.data.ref})});
    return immutableData({ok:true,target:{resource:uri,ref:parsed.data.ref},resource,element});
  }
  references():readonly SemanticReferenceUse[]{
    const uses:SemanticReferenceUse[]=[];
    for(const[ri,resource]of this.document.resources.entries())for(const[ei,element]of resource.elements.entries())for(const[property,values]of Object.entries(element.properties))for(const[vi,atom]of values.entries()){
      if(atom&&typeof atom==='object'&&'ref'in atom)uses.push({reference:atom,resourceUri:resource.uri,elementId:element.id,property,valueIndex:vi,path:pointer(['resources',ri,'elements',ei,'properties',property,vi])});
    }
    const data=this.document.profileData;
    if(data){
      const use=(reference:UmlModelReference,resourceUri:string,elementId:string,path:string,relatedElements?:readonly UmlProfileIdentity[])=>uses.push({reference,resourceUri,elementId,property:'profileData',valueIndex:0,path,origin:'profile-data',...(relatedElements?{relatedElements}:{})});
      for(const[i,binding]of data.bindings.entries())for(const field of ['application','profile'] as const)use(binding[field],binding.application.resource,binding.application.ref,`/profileData/bindings/${i}/${field}`);
      for(const[i,instance]of data.instances.entries()){
        for(const field of ['profile','stereotype','base'] as const)use(instance[field],instance.resource,instance.id,`/profileData/instances/${i}/${field}`);
        for(const[j,property]of (instance.baseProperties??[]).entries())use(property,instance.resource,instance.id,`/profileData/instances/${i}/baseProperties/${j}`,[property]);
        for(const[j,tag]of instance.values.entries()){
          use(tag.property,instance.resource,instance.id,`/profileData/instances/${i}/values/${j}/property`,[tag.property]);
          for(const[k,atom]of tag.values.entries())if(atom&&typeof atom==='object'&&'ref'in atom)use(atom,instance.resource,instance.id,`/profileData/instances/${i}/values/${j}/values/${k}`,[tag.property]);
        }
      }
    }
    return immutableData(uses);
  }
  unresolved():readonly SemanticDiagnostic[]{
    return immutableData(this.references().flatMap(use=>{const result=this.resolve(use.reference,use.resourceUri,{path:use.path,elementId:use.elementId});return result.ok?[]:[use.relatedElements?{...result.diagnostic,elementId:use.elementId,relatedElements:use.relatedElements}:result.diagnostic];}));
  }
}
