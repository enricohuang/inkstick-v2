import {nativeWorkConsumer} from './native-work.js';
import {getNativeStructuralPolicy} from './structural-policy.js';
import {getUmlMetamodelCatalog,MetamodelCatalogError,type MetamodelProperty,type UmlMetamodelCatalog} from './catalog.js';
import {immutableData} from './immutable.js';
import {SemanticResourceRepository} from './repository.js';
import {SemanticDataError,SemanticReferenceIndex,type SemanticDiagnostic,type UmlModelAtom,type UmlModelDocument,type UmlModelReference} from './resources.js';

export interface NativeStoredPropertyReport {
  readonly status:'pass-facet'|'invalid'|'unsupported';
  readonly checkedFields:number;
  readonly diagnostics:readonly SemanticDiagnostic[];
  readonly fullModelValidation:false;
}
type Resolved=Extract<ReturnType<SemanticReferenceIndex['resolve']>,{ok:true}>;
const primitivePrefix='http://www.omg.org/spec/UML/20131001/PrimitiveTypes.xmi#';
const pointer=(value:string)=>value.replaceAll('~','~0').replaceAll('/','~1');

// Keep the exact decimal coefficient and exponent. Converting to Number
// would merge distinct values, and expanding a large exponent is unbounded.
export function nativeRealValueKey(value:string):string {
  const match=/^([+-]?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(value)!;
  const fraction=match[3]??'',digits=(match[2]!+fraction).replace(/^0+/,'');
  if(!digits)return '0e0';
  const zeroes=/0+$/.exec(digits)?.[0].length??0;
  const exponent=BigInt(match[4]??'0')-BigInt(fraction.length)+BigInt(zeroes);
  return (match[1]==='-'?'-':'')+digits.slice(0,digits.length-zeroes)+'e'+exponent;
}

/** Stored/native field facet;not complete implied-value or M1 value semantics. */
export class NativeStoredPropertyIndex {
  #consumeWork?:()=>void;
  readonly document:UmlModelDocument;
  readonly capabilities=immutableData({storedPropertyTypes:true,storedCardinality:true,storedCollectionEquality:true,impliedValues:false,fullModelValidation:false}as const);
  #catalog:UmlMetamodelCatalog;
  #references:SemanticReferenceIndex;
  #properties=new Map<string,readonly MetamodelProperty[]>();
  #enums=new Map<string,ReadonlySet<string>>();
  #paths=new Map<string,string>();
  constructor(document:UmlModelDocument,options:{readonly consumeWork?:()=>void}={}){
    this.#consumeWork=nativeWorkConsumer(options.consumeWork);
    getNativeStructuralPolicy(document.umlVersion,'stored-property-policy-unavailable');
    this.document=new SemanticResourceRepository(document).snapshot();
    this.#catalog=getUmlMetamodelCatalog(this.document.umlVersion);this.#references=new SemanticReferenceIndex(this.document);
    for(const definition of this.#catalog.definitions().filter(d=>d.kind==='Enumeration'))this.#enums.set(definition.id,new Set(this.#catalog.definitions().filter(d=>d.owner===definition.id&&d.kind==='EnumerationLiteral').map(d=>d.facts!.name!)));
    for(const[ri,resource]of this.document.resources.entries())for(const[ei,element]of resource.elements.entries()){this.#consumeWork?.();this.#paths.set(JSON.stringify([resource.uri,element.id]),`/resources/${ri}/elements/${ei}`);}
    Object.freeze(this);
  }
  #resolve(reference:UmlModelReference,fromResourceUri?:string):Resolved{
    this.#consumeWork?.();
    const result=this.#references.resolve(reference,fromResourceUri);
    if(!result.ok)throw new SemanticDataError([result.diagnostic]);return result;
  }
  #issue(subject:Resolved,property:string,code:string,message:string,category:SemanticDiagnostic['category']='invalid-model',index?:number):SemanticDiagnostic{
    return {severity:'error',category,code,message,path:this.#paths.get(JSON.stringify([subject.target.resource,subject.element.id]))!+'/properties/'+pointer(property)+(index===undefined?'':'/'+index),resourceUri:subject.target.resource,elementId:subject.element.id,hint:category==='unsupported-capability'?'Correct the native field or supply implemented profile/type metadata;unknown standard data is not counted as implemented.':'Use the native property type,cardinality and collection semantics;IDs remain distinct from labels.'};
  }
  #property(subject:Resolved,name:string,diagnostics:SemanticDiagnostic[]):MetamodelProperty|undefined{
    try{return this.#catalog.property(subject.element.metaclass,name);}
    catch(error){
      if(!(error instanceof MetamodelCatalogError))throw error;
      diagnostics.push(this.#issue(subject,name,'unknown-native-property',error.message,'unsupported-capability'));return;
    }
  }
  #key(subject:Resolved,property:MetamodelProperty,atom:UmlModelAtom,index:number,diagnostics:SemanticDiagnostic[]):string|undefined{
    this.#consumeWork?.();const type=property.typeReference;
    const bad=()=>{diagnostics.push(this.#issue(subject,property.name,'native-property-type',`'${property.definition.id}' requires native '${type}'.`,'invalid-model',index));return undefined;};
    if(type?.startsWith(primitivePrefix)){
      switch(type.slice(primitivePrefix.length)){
        case 'String':return typeof atom==='string'?'string:'+atom:bad();
        case 'Boolean':return typeof atom==='boolean'?'boolean:'+atom:bad();
        case 'Integer':return atom&&typeof atom==='object'&&'integer'in atom?'integer:'+atom.integer:bad();
        case 'Real':return atom&&typeof atom==='object'&&'real'in atom?'real:'+nativeRealValueKey(atom.real):bad();
        case 'UnlimitedNatural':
          if(atom&&typeof atom==='object'&&'unlimited'in atom)return 'unlimited:*';
          if(atom&&typeof atom==='object'&&'integer'in atom&&BigInt(atom.integer)>=0n)return 'natural:'+atom.integer;
          return bad();
      }
    }
    if(type&&this.#enums.has(type)){
      if(typeof atom==='string'&&this.#enums.get(type)!.has(atom))return 'enum:'+type+':'+atom;
      diagnostics.push(this.#issue(subject,property.name,'native-enumeration-literal',`'${property.definition.id}' requires one of ${[...this.#enums.get(type)!].join(', ')}.`,'invalid-model',index));return;
    }
    if(type&&this.#catalog.definitions(type).some(d=>d.kind==='Class')){
      if(!atom||typeof atom!=='object'||!('ref'in atom))return bad();
      const target=this.#references.resolve(atom,subject.target.resource,{path:this.#paths.get(JSON.stringify([subject.target.resource,subject.element.id]))!+'/properties/'+pointer(property.name)+'/'+index,elementId:subject.element.id});
      if(!target.ok){diagnostics.push(target.diagnostic);return;}
      if(!this.#catalog.isSubtypeOf(target.element.metaclass,type))return bad();
      return 'ref:'+JSON.stringify([target.target.resource,target.target.ref]);
    }
    diagnostics.push(this.#issue(subject,property.name,'native-property-type-unavailable',`Type metadata for '${property.definition.id}' is not implemented.`,'unsupported-capability',index));return;
  }
  #validate(subject:Resolved,property:MetamodelProperty,values:readonly UmlModelAtom[],diagnostics:SemanticDiagnostic[]):readonly string[]{
    // Use the exact Property descriptor from the selected normative UML XMI.
    // The order and uniqueness flags apply to its stored collection.
    if(values.length<property.lower||(property.upper!=='*'&&values.length>property.upper))diagnostics.push(this.#issue(subject,property.name,'native-property-cardinality',`'${property.definition.id}' requires ${property.lower}..${property.upper} values;received ${values.length}.`));
    const keys:string[]=[],seen=new Set<string>();
    for(const[index,atom]of values.entries()){
      const key=this.#key(subject,property,atom,index,diagnostics);if(key===undefined)continue;
      if(property.unique&&seen.has(key))diagnostics.push(this.#issue(subject,property.name,'native-property-unique',`'${property.definition.id}' requires unique values;this value repeats an earlier native value.`,'invalid-model',index));
      seen.add(key);keys.push(key);
    }
    return keys;
  }
  inspect():NativeStoredPropertyReport{
    const diagnostics:SemanticDiagnostic[]=[];let checkedFields=0;
    for(const resource of this.document.resources)for(const element of resource.elements){
      const subject=this.#resolve({ref:element.id,resource:resource.uri});
      for(const[name,values]of Object.entries(element.properties)){
        this.#consumeWork?.();
        const property=this.#property(subject,name,diagnostics);if(!property)continue;
        this.#validate(subject,property,values,diagnostics);checkedFields++;
      }
      let properties=this.#properties.get(element.metaclass);
      if(!properties){properties=this.#catalog.properties(element.metaclass);this.#properties.set(element.metaclass,properties);}
      for(const property of properties){
        this.#consumeWork?.();
        const scalar=property.typeReference?.startsWith(primitivePrefix)||this.#enums.has(property.typeReference??'');
        if(!Object.hasOwn(element.properties,property.name)&&scalar&&property.lower>0&&!property.derived&&!property.declaredDefault)diagnostics.push(this.#issue(subject,property.name,'native-required-scalar',`'${property.definition.id}' requires a value and declares no native default.`));
      }
    }
    return immutableData({status:diagnostics.some(d=>d.category==='invalid-model')?'invalid':diagnostics.length?'unsupported':'pass-facet',checkedFields,diagnostics,fullModelValidation:false});
  }
  assertStoredProperties():void{
    const report=this.inspect();if(report.diagnostics.length)throw new SemanticDataError(report.diagnostics);
  }
  /** Compare stored presence/collections;does not infer omitted/defaulted values. */
  equivalentStoredValues(first:UmlModelReference,second:UmlModelReference,name:string,fromResourceUri?:string):boolean{
    const a=this.#resolve(first,fromResourceUri),b=this.#resolve(second,fromResourceUri),diagnostics:SemanticDiagnostic[]=[];
    const pa=this.#property(a,name,diagnostics),pb=this.#property(b,name,diagnostics);
    if(diagnostics.length)throw new SemanticDataError(diagnostics);
    if(pa!.typeReference!==pb!.typeReference||pa!.ordered!==pb!.ordered||pa!.unique!==pb!.unique)throw new SemanticDataError([this.#issue(a,name,'incomparable-native-properties','Stored comparison requires matching native type,ordering and uniqueness.','unsupported-capability')]);
    const av=a.element.properties[name],bv=b.element.properties[name];
    const ak=av===undefined?undefined:this.#validate(a,pa!,av,diagnostics),bk=bv===undefined?undefined:this.#validate(b,pb!,bv,diagnostics);
    if(diagnostics.length)throw new SemanticDataError(diagnostics);
    if(ak===undefined||bk===undefined)return ak===bk;
    const left=pa!.ordered?[...ak]:[...ak].sort(),right=pb!.ordered?[...bk]:[...bk].sort();
    return left.length===right.length&&left.every((key,i)=>key===right[i]);
  }
}
