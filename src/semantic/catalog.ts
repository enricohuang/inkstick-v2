import { cmofSuperclassReferences, cmofMetadataBound, cmofDeclaredDefault, type MetamodelSourceDialect } from './source-metadata-dialect.js';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {semanticCatalogSha256ByRelease} from './catalog-pin.js';
import {immutableData as freeze} from './immutable.js';

/** Selected program releases; inclusion does not advertise implemented semantics. */
export const semanticUmlReleases = ['1.1','1.2','1.3','1.4','1.5','2.0','2.1.1','2.1.2','2.2','2.3','2.4','2.4.1','2.5','2.5.1'] as const;
export type SemanticUmlRelease = typeof semanticUmlReleases[number];
export const implementedMetamodelReleases=['2.3','2.4','2.5','2.5.1'] as const;
type ImplementedMetamodelRelease=typeof implementedMetamodelReleases[number];
export type MetamodelArtifact = 'UML'|'PrimitiveTypes'|'StandardProfile'|'StandardProfileL2'|'StandardProfileL3'|'UMLDI';
export type CatalogErrorCode = 'unknown-uml-release'|'unavailable-metamodel'|'catalog-integrity'|'unknown-definition'|'ambiguous-definition'|'unknown-metaclass'|'abstract-metaclass'|'ambiguous-property'|'invalid-source-metadata';

export class MetamodelCatalogError extends Error {
  constructor(readonly code:CatalogErrorCode,message:string,readonly sourceIds:readonly string[]=[]) {
    super(message);this.name='MetamodelCatalogError';
  }
}

export interface MetamodelLiteral {
  readonly field:string;
  readonly kind:string|null;
  /** Absent source value is retained; its native literal default is separate. */
  readonly value:string|null;
  readonly sourceId:string|null;
  readonly references:Readonly<Record<string,readonly string[]>>;
}
export interface MetamodelDefinition {
  readonly id:string;
  readonly occurrence:number;
  readonly kind:string;
  readonly namespace:string|null;
  readonly owner:string|null;
  readonly sourcePath:string;
  /** Exact supplemental native attributes omitted by the original fact inventory. */
  readonly sourceAttributes?:Readonly<Record<string,string>>;
  readonly facts?:Readonly<Record<string,string>>;
  readonly references?:Readonly<Record<string,readonly string[]>>;
  readonly literals?:readonly MetamodelLiteral[];
  readonly roles?:readonly string[];
  readonly languages?:readonly string[];
  readonly bodyHashes?:readonly string[];
}
export interface MetamodelSource {
  readonly name:MetamodelArtifact;
  readonly url:string;
  readonly sha256:string;
}
interface ArtifactData extends MetamodelSource {readonly records:readonly MetamodelDefinition[];}
interface CatalogData {readonly sourceDialect?:MetamodelSourceDialect;readonly schemaVersion:1;readonly umlVersion:ImplementedMetamodelRelease;readonly scope:'source-metadata-only';readonly artifacts:readonly ArtifactData[];}
export interface MetamodelProperty {
  readonly definition:MetamodelDefinition;
  readonly name:string;
  readonly typeReference:string|undefined;
  readonly lower:number;
  readonly upper:number|'*';
  readonly ordered:boolean;
  readonly unique:boolean;
  readonly readOnly:boolean;
  readonly derived:boolean;
  readonly derivedUnion:boolean;
  readonly composite:boolean;
  readonly subsets:readonly string[];
  readonly redefines:readonly string[];
  readonly opposites:readonly string[];
  readonly declaredDefault:MetamodelLiteral|undefined;
}
export interface MetamodelSourceIssue {
  readonly code:'duplicate-source-id';
  readonly artifact:MetamodelArtifact;
  readonly id:string;
  readonly sourcePaths:readonly string[];
}

/** Read-only reflection, separate from model validation, execution and drawing. */
export interface UmlMetamodelCatalog {
  readonly version:SemanticUmlRelease;
  readonly sources:readonly MetamodelSource[];
  readonly issues:readonly MetamodelSourceIssue[];
  readonly capabilities:{readonly metadata:true;readonly modelValidation:false;readonly semanticInterpretation:false;readonly modelInterchange:false;readonly diagramInterchange:false;readonly execution:false};
  definitions(id?:string,artifact?:MetamodelArtifact):readonly MetamodelDefinition[];
  definition(id:string,artifact?:MetamodelArtifact):MetamodelDefinition;
  metaclasses():readonly MetamodelDefinition[];
  metaclass(id:string):MetamodelDefinition;
  requireConcreteMetaclass(id:string):MetamodelDefinition;
  directParents(id:string):readonly string[];
  allParents(id:string):readonly string[];
  isSubtypeOf(id:string,ancestor:string):boolean;
  propertyById(id:string):MetamodelProperty;
  properties(id:string):readonly MetamodelProperty[];
  property(id:string,name:string):MetamodelProperty;
  /** Binary association ends queryable from this exact source metaclass. */
  associationEnds(id:string):readonly MetamodelProperty[];
  /** Exact end ID or unambiguous role name;includes Association-owned ends. */
  associationEnd(id:string,nameOrId:string):MetamodelProperty;
}

function bound(definition:MetamodelDefinition,field:'lowerValue'|'upperValue'):number|'*' {
  const literal=definition.literals?.find(v=>v.field===field);
  if(!literal)return 1;
  if(literal.kind!=='LiteralInteger'&&literal.kind!=='LiteralUnlimitedNatural')throw new MetamodelCatalogError('invalid-source-metadata','Nonliteral metamodel multiplicity requires a reviewed interpretation.',[definition.id]);
  if(literal.value==='*'&&field==='upperValue')return '*';
  const value=literal.value===null?0:Number(literal.value);
  if(!Number.isSafeInteger(value)||value<0)throw new MetamodelCatalogError('invalid-source-metadata','Invalid native metamodel multiplicity literal.',[definition.id]);
  return value;
}

interface SourceDialectAdapter {
  parents(id:string,definition:MetamodelDefinition,records:readonly MetamodelDefinition[]):readonly string[];
  bound(definition:MetamodelDefinition,field:'lowerValue'|'upperValue'):number|'*';
  composite(definition:MetamodelDefinition):boolean;
  declaredDefault(definition:MetamodelDefinition):MetamodelLiteral|undefined;
}
const sourceDialects:Readonly<Record<MetamodelSourceDialect,SourceDialectAdapter>>={
  'uml-xmi':{
    parents:(id,_definition,records)=>records.filter(r=>r.kind==='Generalization'&&r.owner===id).flatMap(r=>r.references?.general??[]),
    bound,composite:d=>d.facts?.aggregation==='composite',declaredDefault:d=>d.literals?.find(v=>v.field==='defaultValue'),
  },
  'cmof-2.0-xmi2.1':{
    parents:(_id,d)=>[...cmofSuperclassReferences(d)],
    bound:(d,field)=>cmofMetadataBound(d,field,message=>{throw new MetamodelCatalogError('invalid-source-metadata',message,[d.id]);}),
    composite:d=>d.facts?.isComposite==='true',
    declaredDefault:cmofDeclaredDefault,
  },
};

class PinnedCatalog implements UmlMetamodelCatalog {
  readonly version:ImplementedMetamodelRelease;
  readonly sources:readonly MetamodelSource[];
  readonly issues:readonly MetamodelSourceIssue[];
  readonly capabilities=freeze({metadata:true,modelValidation:false,semanticInterpretation:false,modelInterchange:false,diagramInterchange:false,execution:false} as const);
  #dialect:SourceDialectAdapter;
  #artifacts=new Map<MetamodelArtifact,ArtifactData>();
  #ids=new Map<MetamodelArtifact,Map<string,readonly MetamodelDefinition[]>>();
  #classes:readonly MetamodelDefinition[];
  // Catalog source records are deeply frozen. Successful query results can be
  // shared for this exact release without caching model state or failures.
  #parentLists=new Map<string,readonly string[]>();
  #ancestorLists=new Map<string,readonly string[]>();
  #propertyLists=new Map<string,readonly MetamodelProperty[]>();
  #associationProperties?:readonly MetamodelProperty[];
  #associationEnds=new Map<string,readonly MetamodelProperty[]>();
  constructor(data:CatalogData){
    freeze(data);this.version=data.umlVersion;
    this.#dialect=sourceDialects[data.sourceDialect??'uml-xmi'];if(!this.#dialect)throw new MetamodelCatalogError('catalog-integrity','Unknown native source metadata dialect.');
    const issues:MetamodelSourceIssue[]=[];
    // Source IDs can repeat within one artifact. Preserve every occurrence
    // so lookup cannot silently choose a different constraint or property.
    for (const artifact of data.artifacts) {
      this.#artifacts.set(artifact.name,artifact);
      const index=new Map<string,MetamodelDefinition[]>();
      for(const record of artifact.records){const list=index.get(record.id)??[];list.push(record);index.set(record.id,list);}
      for(const[id,records]of index){freeze(records);if(records.length>1)issues.push({code:'duplicate-source-id',artifact:artifact.name,id,sourcePaths:records.map(r=>r.sourcePath)});}
      this.#ids.set(artifact.name,index);
    }
    this.sources=freeze(data.artifacts.map(({name,url,sha256})=>({name,url,sha256})));
    this.issues=freeze(issues);
    this.#classes=freeze(this.definitions().filter(r=>r.kind==='Class'));
    Object.freeze(this);
  }
  definitions(id?:string,artifact:MetamodelArtifact='UML'):readonly MetamodelDefinition[]{
    return id===undefined?this.#artifacts.get(artifact)?.records??Object.freeze([]):this.#ids.get(artifact)?.get(id)??Object.freeze([]);
  }
  definition(id:string,artifact:MetamodelArtifact='UML'):MetamodelDefinition{
    const records=this.definitions(id,artifact);
    if(!records.length)throw new MetamodelCatalogError('unknown-definition',`No ${artifact} metadata definition '${id}'. Use exact source identifiers.`,[id]);
    if(records.length!==1)throw new MetamodelCatalogError('ambiguous-definition',`Source ID '${id}' has ${records.length} occurrences;use definitions() and sourcePath to inspect each.`,[id]);
    return records[0]!;
  }
  metaclasses():readonly MetamodelDefinition[]{return this.#classes;}
  metaclass(id:string):MetamodelDefinition{
    const records=this.definitions(id);
    if(!records.some(r=>r.kind==='Class'))throw new MetamodelCatalogError('unknown-metaclass',`'${id}' is not a UML metaclass in the pinned ${this.version} catalog.`,[id]);
    const record=this.definition(id);
    return record;
  }
  requireConcreteMetaclass(id:string):MetamodelDefinition{
    const record=this.metaclass(id);
    if(record.facts?.isAbstract==='true')throw new MetamodelCatalogError('abstract-metaclass',`'${id}' is abstract;choose a concrete native UML metaclass.`,[id]);
    return record;
  }
  directParents(id:string):readonly string[]{
    const cached=this.#parentLists.get(id);if(cached)return cached;
    this.metaclass(id);
    const result=freeze(this.#dialect.parents(id,this.metaclass(id),this.definitions()));
    this.#parentLists.set(id,result);return result;
  }
  allParents(id:string):readonly string[]{
    const cached=this.#ancestorLists.get(id);if(cached)return cached;
    this.metaclass(id);
    const seen=new Set<string>(),active=new Set<string>();
    const visit=(current:string)=>{
      if(active.has(current))throw new MetamodelCatalogError('invalid-source-metadata','Cyclic metaclass inheritance in pinned source metadata.',[current]);
      active.add(current);
      for(const parent of this.directParents(current)){
        if(active.has(parent))throw new MetamodelCatalogError('invalid-source-metadata','Cyclic metaclass inheritance in pinned source metadata.',[parent]);
        if(!seen.has(parent)){seen.add(parent);visit(parent);}
      }
      active.delete(current);
    };
    visit(id);const result=freeze([...seen]);this.#ancestorLists.set(id,result);return result;
  }
  isSubtypeOf(id:string,ancestor:string):boolean{
    this.metaclass(id);this.metaclass(ancestor);return id===ancestor||this.allParents(id).includes(ancestor);
  }
  propertyById(id:string):MetamodelProperty{
    const definition=this.definition(id);
    if(definition.kind!=='Property')throw new MetamodelCatalogError('unknown-definition',`'${id}' does not identify a UML metamodel Property.`,[id]);
    const facts=definition.facts??{},references=definition.references??{};
    const association=references.association?.[0];
    const ends=association?this.definition(association).references?.memberEnd??[]:[];
    const lower = this.#dialect.bound(definition, 'lowerValue');
    if (lower === '*') {
      throw new MetamodelCatalogError('invalid-source-metadata', 'A lower bound cannot be unlimited.', [id]);
    }
    return freeze({
      definition,
      name: facts.name ?? '',
      typeReference: references.type?.[0],
      lower,
      upper: this.#dialect.bound(definition, 'upperValue'),
      ordered: facts.isOrdered === 'true',
      unique: facts.isUnique !== 'false',
      readOnly: facts.isReadOnly === 'true',
      derived: facts.isDerived === 'true',
      derivedUnion: facts.isDerivedUnion === 'true',
      composite: this.#dialect.composite(definition),
      subsets: references.subsettedProperty ?? [],
      redefines: references.redefinedProperty ?? [],
      opposites: references.opposite ?? (ends.length === 2 ? ends.filter(end => end !== id) : []),
      declaredDefault: this.#dialect.declaredDefault(definition),
    });
  }
  properties(id:string):readonly MetamodelProperty[]{
    const cached=this.#propertyLists.get(id);if(cached)return cached;
    const owners=new Set([id,...this.allParents(id)]);
    const definitions=this.definitions().filter(r=>r.kind==='Property'&&r.owner!==null&&owners.has(r.owner));
    const hidden=new Set<string>();
    const hide=(propertyId:string,active=new Set<string>())=>{
      if(active.has(propertyId))throw new MetamodelCatalogError('invalid-source-metadata','Cyclic property redefinition in source metadata.',[propertyId]);
      active.add(propertyId);hidden.add(propertyId);
      for(const parent of this.definition(propertyId).references?.redefinedProperty??[])hide(parent,new Set(active));
    };
    for(const property of definitions)for(const parent of property.references?.redefinedProperty??[])hide(parent);
    const result=freeze(definitions.filter(p=>!hidden.has(p.id)).map(p=>this.propertyById(p.id)));
    this.#propertyLists.set(id,result);return result;
  }
  property(id:string,name:string):MetamodelProperty{
    const records=this.properties(id).filter(p=>p.name===name);
    if(!records.length)throw new MetamodelCatalogError('unknown-definition',`Metaclass '${id}' has no applicable property '${name}'.`,[id]);
    if(records.length!==1)throw new MetamodelCatalogError('ambiguous-property',`Property name '${name}' is ambiguous in '${id}';use the exact source property identifier.`,records.map(r=>r.definition.id));
    return records[0]!;
  }
  associationEnds(id:string):readonly MetamodelProperty[]{
    let result=this.#associationEnds.get(id);if(result)return result;
    const sourceTypes=new Set([id,...this.allParents(id)]);
    this.#associationProperties??=freeze(this.definitions().filter(d=>d.kind==='Property'&&d.references?.association?.length).map(d=>this.propertyById(d.id)));
    const applicable=this.#associationProperties.filter(p=>p.opposites.some(other=>sourceTypes.has(this.propertyById(other).typeReference??'')));
    const hidden=new Set<string>(),queue=applicable.flatMap(p=>p.redefines);
    for(let at=0;at<queue.length;at++){const parent=queue[at]!;if(hidden.has(parent))continue;hidden.add(parent);queue.push(...this.propertyById(parent).redefines);}
    result=freeze(applicable.filter(p=>!hidden.has(p.definition.id)));this.#associationEnds.set(id,result);return result;
  }
  associationEnd(id:string,nameOrId:string):MetamodelProperty{
    const records=this.associationEnds(id),exact=records.find(p=>p.definition.id===nameOrId);
    if(exact)return exact;
    const named=records.filter(p=>p.name===nameOrId);
    if(!named.length)throw new MetamodelCatalogError('unknown-definition','Metaclass '+id+' has no applicable association end '+nameOrId+'.',[id,nameOrId]);
    if(named.length!==1)throw new MetamodelCatalogError('ambiguous-property','Association role '+nameOrId+' is ambiguous in '+id+';select its exact source end ID.',named.map(p=>p.definition.id));
    return named[0]!;
  }
}

const catalogs=new Map<ImplementedMetamodelRelease,UmlMetamodelCatalog>();
/** Exact release required. Existing v1 notation profiles keep their own API. */
export function getUmlMetamodelCatalog(version:string):UmlMetamodelCatalog {
  if(!(semanticUmlReleases as readonly string[]).includes(version))throw new MetamodelCatalogError('unknown-uml-release','Unknown UML release '+version+'. Select an exact semantic program release: '+semanticUmlReleases.join(', ')+'.');
  if(!(implementedMetamodelReleases as readonly string[]).includes(version))throw new MetamodelCatalogError('unavailable-metamodel','Native UML '+version+' metadata is not implemented yet;it is not aliased to another release. Existing diagram notation profiles remain separate.');
  const release=version as ImplementedMetamodelRelease;
  let catalog=catalogs.get(release);
  if(!catalog){
    const bytes=readFileSync(new URL('../../schema/semantic/uml-'+release+'.catalog.json',import.meta.url));
    if(createHash('sha256').update(bytes).digest('hex')!==semanticCatalogSha256ByRelease[release])throw new MetamodelCatalogError('catalog-integrity','Bundled metadata differs from its reviewed source-fact pin. Rebuild from the pinned inventory.');
    const data=JSON.parse(bytes.toString()) as CatalogData;
    if(data.umlVersion!==release||data.scope!=='source-metadata-only'||data.schemaVersion!==1)throw new MetamodelCatalogError('catalog-integrity','Unexpected bundled metadata format or native release.');
    catalog=new PinnedCatalog(data);catalogs.set(release,catalog);
  }
  return catalog;
}
