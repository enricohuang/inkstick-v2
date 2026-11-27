import {nativeWorkConsumer} from './native-work.js';
import {getUmlMetamodelCatalog,MetamodelCatalogError,type UmlMetamodelCatalog} from './catalog.js';
import {immutableData} from './immutable.js';
import {parseUmlModelJson,SemanticDataError,SemanticReferenceIndex,type SemanticDiagnostic,type UmlModelDocument,type UmlModelResource,type UmlModelElement,type UmlModelAtom,type UmlProfileData} from './resources.js';

export type SemanticReferencePolicy='strict'|'preserve-unloaded';
type Install=(candidate:UmlModelDocument,baseRevision:number)=>UmlModelDocument;
function editError(code:string,message:string,hint:string,extra:Partial<SemanticDiagnostic>={}):never{
  throw new SemanticDataError([{severity:'error',category:'edit-conflict',code,message,hint,path:'',...extra}]);
}

/** Atomic record storage with concrete metaclass admission and reference checks. */
export class SemanticResourceRepository {
  readonly referencePolicy:SemanticReferencePolicy;
  readonly capabilities=immutableData({atomicRecords:true,nativeMetaclassAdmission:true,nativeModelValidation:false,semanticOwnership:false,derivedQueries:false} as const);
  #document:UmlModelDocument;
  #revision=0;
  #catalog:UmlMetamodelCatalog;
  constructor(document:UmlModelDocument,options:{readonly referencePolicy?:SemanticReferencePolicy}={}){
    this.referencePolicy=options.referencePolicy??'strict';
    if(!['strict','preserve-unloaded'].includes(this.referencePolicy))editError('unknown-reference-policy','Unknown reference integrity policy.','Use strict or explicitly preserve-unloaded.');
    const parsed=parseUmlModelJson(document);
    try{this.#catalog=getUmlMetamodelCatalog(parsed.umlVersion);}
    catch(error){
      if(!(error instanceof MetamodelCatalogError))throw error;
      throw new SemanticDataError([{severity:'error',category:'unsupported-capability',code:error.code,path:'/umlVersion',message:error.message,hint:'Select an implemented native catalog;transport admission alone does not implement that native release.'}]);
    }
    this.#document=this.#prepare(parsed);
    Object.freeze(this);
  }
  get revision():number{return this.#revision;}
  snapshot():UmlModelDocument{return this.#document;}
  referenceDiagnostics():readonly SemanticDiagnostic[]{return new SemanticReferenceIndex(this.#document).unresolved();}
  #prepare(document:UmlModelDocument):UmlModelDocument{
    const parsed=parseUmlModelJson(document),diagnostics:SemanticDiagnostic[]=[];
    for(const[ri,resource]of parsed.resources.entries())for(const[ei,element]of resource.elements.entries()){
      try{this.#catalog.requireConcreteMetaclass(element.metaclass);}
      catch(error){
        if(!(error instanceof MetamodelCatalogError))throw error;
        diagnostics.push({severity:'error',category:error.code==='abstract-metaclass'?'invalid-model':'unsupported-capability',code:error.code,message:error.message,hint:'Use a concrete native metaclass;unknown standard/profile types are not implemented by storing their data.',path:`/resources/${ri}/elements/${ei}/metaclass`,resourceUri:resource.uri,elementId:element.id});
      }
    }
    const unresolved=new SemanticReferenceIndex(parsed).unresolved();
    diagnostics.push(...unresolved.filter(d=>this.referencePolicy!=='preserve-unloaded'||d.code!=='resource-unavailable'));
    if(diagnostics.length)throw new SemanticDataError(diagnostics);
    return parsed;
  }
  #install(candidate: UmlModelDocument, baseRevision: number): UmlModelDocument {
    // Competing edits may have started from the same immutable snapshot. Only
    // the transaction that still targets the current revision can publish.
    if (baseRevision !== this.#revision) {
      editError('stale-transaction', `Transaction revision ${baseRevision} differs from current revision ${this.#revision}.`,
        'Start a new transaction from the current immutable snapshot;no edits were published.');
    }
    const prepared = this.#prepare(candidate);
    this.#document = prepared;
    this.#revision++;
    return prepared;
  }
  beginTransaction():SemanticResourceTransaction{
    return new SemanticResourceTransaction(this.#document,this.#revision,this.#catalog,(candidate,revision)=>this.#install(candidate,revision));
  }
}

interface MutableResource {readonly uri:string;readonly elements:Map<string,UmlModelElement>;}
export class SemanticResourceTransaction {
  readonly baseRevision:number;
  #state:'active'|'committed'|'aborted'|'failed'='active';
  #header:Pick<UmlModelDocument,'format'|'version'|'umlVersion'|'profileData'>;
  #resources=new Map<string,MutableResource>();
  #catalog:UmlMetamodelCatalog;
  #install:Install;#consumeWork?:()=>void;
  constructor(document:UmlModelDocument,baseRevision:number,catalog:UmlMetamodelCatalog,install:Install,options:{readonly consumeWork?:()=>void}={}){
    this.#consumeWork=nativeWorkConsumer(options.consumeWork);
    this.baseRevision=baseRevision;this.#catalog=catalog;this.#install=install;
    this.#header={format:document.format,version:document.version,umlVersion:document.umlVersion,...(document.profileData?{profileData:document.profileData}:{})};
    for(const resource of document.resources)this.#resources.set(resource.uri,{uri:resource.uri,elements:new Map(resource.elements.map(e=>{this.#consumeWork?.();return[e.id,e]as const;}))});
    Object.freeze(this);
  }
  get state():string{return this.#state;}
  #active():void{
    if(this.#state!=='active')editError('transaction-closed',`Transaction is ${this.#state}.`,'Start a fresh transaction;closed transactions cannot publish or mutate data.');
  }
  #resource(uri:string):MutableResource{
    this.#consumeWork?.();
    const resource=this.#resources.get(uri);
    if(!resource)editError('resource-not-loaded',`Resource '${uri}' is not staged.`,'Load the resource before editing its records.',{resourceUri:uri});
    return resource;
  }
  #element(uri:string,id:string):UmlModelElement{
    this.#consumeWork?.();
    const record=this.#resource(uri).elements.get(id);
    if(!record)editError('element-not-found',`Resource '${uri}' has no staged element '${id}'.`,'Use the exact resource/element identity.',{resourceUri:uri,elementId:id});
    return record;
  }
  #path(uri:string,id:string):string{
    return `/resources/${[...this.#resources.keys()].indexOf(uri)}/elements/${[...this.#resource(uri).elements.keys()].indexOf(id)}`;
  }
  #parseResource(resource:UmlModelResource):UmlModelResource{
    const parsed=parseUmlModelJson({...this.#header,resources:[resource]}).resources[0]!;this.#spendResource(parsed);return parsed;
  }
  #spendResource(resource:UmlModelResource):void{
    if(!this.#consumeWork)return;for(const e of resource.elements){this.#consumeWork();for(const values of Object.values(e.properties))for(const _ of values)this.#consumeWork();}
  }
  loadResource(resource:UmlModelResource):this{
    this.#active();const parsed=this.#parseResource(resource);
    if(this.#resources.has(parsed.uri))editError('resource-already-loaded',`Resource '${parsed.uri}' is already staged.`,'Use replaceResourceRecords explicitly to replace existing data.',{resourceUri:parsed.uri});
    this.#resources.set(parsed.uri,{uri:parsed.uri,elements:new Map(parsed.elements.map(e=>[e.id,e]))});return this;
  }
  replaceResourceRecords(resource:UmlModelResource):this{
    this.#active();const parsed=this.#parseResource(resource);this.#resource(parsed.uri);
    this.#resources.set(parsed.uri,{uri:parsed.uri,elements:new Map(parsed.elements.map(e=>[e.id,e]))});return this;
  }
  unloadResource(uri:string):this{
    this.#active();this.#resource(uri);this.#resources.delete(uri);return this;
  }
  createElementRecord(uri:string,element:UmlModelElement):this{
    this.#active();const resource=this.#resource(uri);
    const parsed=this.#parseResource({uri,elements:[element]}).elements[0]!;
    if(resource.elements.has(parsed.id))editError('element-already-exists',`Element '${parsed.id}' already exists in '${uri}'.`,'Use replaceElementRecord explicitly;an ID collision never replaces an element.',{resourceUri:uri,elementId:parsed.id});
    resource.elements.set(parsed.id,parsed);return this;
  }
  replaceElementRecord(uri:string,element:UmlModelElement):this{
    this.#active();this.#element(uri,element.id);
    const parsed=this.#parseResource({uri,elements:[element]}).elements[0]!;
    this.#resource(uri).elements.set(parsed.id,parsed);return this;
  }
  /** Record removal only. This is not native UML cascading element deletion. */
  removeElementRecord(uri:string,id:string):this{
    this.#active();this.#element(uri,id);this.#resource(uri).elements.delete(id);return this;
  }
  /** Passive carrier staging; semantic publication belongs to the native/profile repository. */
  replaceProfileDataRecords(data:UmlProfileData|undefined):this{
    this.#active();
    const {profileData:previous,...header}=this.#header;
    const parsed=parseUmlModelJson({...header,resources:[],...(data===undefined?{}:{profileData:data})});
    if(this.#consumeWork){this.#consumeWork();for(const _ of parsed.profileData?.bindings??[])this.#consumeWork();for(const s of parsed.profileData?.instances??[]){this.#consumeWork();for(const v of s.values){this.#consumeWork();for(const _ of v.values)this.#consumeWork();}}}
    this.#header={...header,...(parsed.profileData?{profileData:parsed.profileData}:{})};return this;
  }
  setRecordProperty(uri:string,id:string,name:string,values:readonly UmlModelAtom[]|undefined):this{
    this.#active();const element=this.#element(uri,id);
    const entries=Object.entries(element.properties).filter(([key])=>key!==name);
    if(values!==undefined)entries.push([name,values]);
    return this.replaceElementRecord(uri,{...element,properties:Object.fromEntries(entries)});
  }
  renameElement(uri:string,id:string,name:string|undefined):this{
    this.#active();const element=this.#element(uri,id);
    if(!this.#catalog.isSubtypeOf(element.metaclass,'NamedElement'))editError('element-not-named',`Metaclass '${element.metaclass}' is not a NamedElement.`,'Use the appropriate native feature;no name is invented.',{resourceUri:uri,elementId:id,path:this.#path(uri,id)});
    return this.setRecordProperty(uri,id,'name',name===undefined?undefined:[name]);
  }
  stagedSnapshot():UmlModelDocument{
    this.#active();this.#consumeWork?.();const parsed=parseUmlModelJson({...this.#header,resources:[...this.#resources.values()].map(r=>({uri:r.uri,elements:[...r.elements.values()]}))});for(const r of parsed.resources)this.#spendResource(r);return parsed;
  }
  commit(): UmlModelDocument {
    this.#active();
    try {
      const published = this.#install(this.stagedSnapshot(), this.baseRevision);
      this.#state = 'committed';
      return published;
    } catch (error) {
      // A rejected commit closes the transaction without changing the live
      // snapshot or revision. Start any retry against a fresh snapshot.
      this.#state = 'failed';
      throw error;
    }
  }
  abort():void{this.#active();this.#state='aborted';this.#resources.clear();}
}
