import {nativeWorkConsumer} from './native-work.js';
import {getNativeStructuralPolicy} from './structural-policy.js';
import {getUmlMetamodelCatalog,type MetamodelProperty,type UmlMetamodelCatalog} from './catalog.js';
import {immutableData} from './immutable.js';
import {SemanticResourceRepository} from './repository.js';
import {SemanticDataError,SemanticReferenceIndex,type SemanticDiagnostic,type UmlModelDocument,type UmlModelElement,type UmlModelReference} from './resources.js';

export interface UmlModelIdentity {readonly resource:string;readonly ref:string;}
interface Edge {readonly owner:UmlModelIdentity;readonly child:UmlModelIdentity;readonly propertyId:string;readonly path:string;}
interface Assertion {readonly subject:UmlModelIdentity;readonly property:MetamodelProperty;readonly values:readonly UmlModelIdentity[];readonly path:string;}
const key=(identity:UmlModelIdentity)=>JSON.stringify([identity.resource,identity.ref]);
const escaped=(value:string)=>value.replaceAll('~','~0').replaceAll('/','~1');
const issue=(code:string,message:string,path:string,hint:string,identity?:UmlModelIdentity,category:SemanticDiagnostic['category']='invalid-model'):SemanticDiagnostic=>({severity:'error',category,code,message,path,hint,resourceUri:identity?.resource,elementId:identity?.ref});

/** Selected native ownership facet. Other constraints/semantics and mutable native
 * operations remain separate;these queries do not claim whole-model validity.
 */
export class NativeOwnershipIndex {
  readonly version:UmlModelDocument['umlVersion'];
  readonly document:UmlModelDocument;
  readonly capabilities=immutableData({nativeOwnershipQueries:true,fullModelValidation:false,mutableOwnership:false} as const);
  #catalog:UmlMetamodelCatalog;
  #references:SemanticReferenceIndex;
  #elements=new Map<string,{identity:UmlModelIdentity;element:UmlModelElement;path:string}>();
  #features=new Map<string,Map<string,readonly MetamodelProperty[]>>();
  #contextProperties=new Map<string,readonly MetamodelProperty[]>();
  #subtypes=new Map<string,boolean>();
  #contributionCache=new Map<string,boolean>();
  #edges=new Map<string,Edge[]>();
  #owners=new Map<string,UmlModelIdentity>();
  #consumeWork?:()=>void;
  constructor(document:UmlModelDocument,options:{readonly consumeWork?:()=>void}={}){
    this.#consumeWork=nativeWorkConsumer(options.consumeWork);
    getNativeStructuralPolicy(document.umlVersion,'ownership-policy-unavailable');
    this.document=new SemanticResourceRepository(document).snapshot();this.version=this.document.umlVersion;
    this.#catalog=getUmlMetamodelCatalog(this.version);this.#references=new SemanticReferenceIndex(this.document);
    for(const[ri,resource]of this.document.resources.entries())for(const[ei,element]of resource.elements.entries()){
      this.#consumeWork?.();const identity={resource:resource.uri,ref:element.id};
      this.#elements.set(key(identity),{identity:immutableData(identity),element,path:`/resources/${ri}/elements/${ei}`});
    }
    const diagnostics:SemanticDiagnostic[]=[],assertions:Assertion[]=[];
    for(const{identity,element,path}of this.#elements.values())for(const[name,values]of Object.entries(element.properties)){
      this.#consumeWork?.();
      const property=this.#feature(element.metaclass,name);
      const propertyPath=path+'/properties/'+escaped(name);
      if(!property){diagnostics.push(issue('unknown-native-property',`Property '${name}' cannot be resolved for native '${element.metaclass}'.`,propertyPath,'Load applicable profile/feature metadata or correct the native property;ownership is not inferred from opaque captions.',identity,'unsupported-capability'));continue;}
      const inverse=property.opposites.map(id=>this.#catalog.propertyById(id)).filter(p=>p.composite);
      const relevant=property.composite||inverse.length>0||property.definition.id==='Element-owner';
      if(!relevant)continue;
      const targets:UmlModelIdentity[]=[];
      for(const[vi,atom]of values.entries()){
        this.#consumeWork?.();
        if(!atom||typeof atom!=='object'||!('ref'in atom)){diagnostics.push(issue('ownership-reference-required','An ownership role requires a model-element reference.',propertyPath+'/'+vi,'Use an explicit reference;primitive values do not establish semantic ownership.',identity));continue;}
        const result=this.#references.resolve(atom,identity.resource,{path:propertyPath+'/'+vi,elementId:identity.ref});
        if(!result.ok){diagnostics.push(result.diagnostic);continue;}
        const target=immutableData({resource:result.target.resource,ref:result.target.ref});targets.push(target);
        if(property.derived)continue;
        if(property.composite)this.#addEdge(identity,target,property,propertyPath+'/'+vi,diagnostics);
        else for(const opposite of inverse){
          const bases=this.#baseComposites(opposite);
          if(!bases.length){diagnostics.push(issue('ownership-base-unavailable',`No writable native containment basis is available for '${opposite.definition.id}'.`,propertyPath+'/'+vi,'Provide the concrete native containment role;derived union membership cannot choose an ambiguous owner role.',identity,'unsupported-capability'));continue;}
          for(const base of bases)this.#addEdge(target,identity,base,propertyPath+'/'+vi,diagnostics);
        }
      }
      if(property.derived)assertions.push({subject:identity,property,values:targets,path:propertyPath});
    }
    if(diagnostics.length)throw new SemanticDataError(diagnostics);
    const incoming=new Map<string,Map<string,UmlModelIdentity>>();
    for(const edges of this.#edges.values())for(const edge of edges){
      this.#consumeWork?.();
      const owners=incoming.get(key(edge.child))??new Map<string,UmlModelIdentity>();
      owners.set(key(edge.owner),edge.owner);incoming.set(key(edge.child),owners);
    }
    // UML 2.5.1 §7.2.3.1 and the normative UML.xmi Element-owner and
    // Element-has_owner roles. Determine ownership from native containment
    // after resolving the effective composite and inverse features.
    for (const child of this.#elements.values()) {
      this.#consumeWork?.();
      const owners=incoming.get(key(child.identity))??new Map<string,UmlModelIdentity>();
      if(owners.size>1)diagnostics.push(issue('multiple-semantic-owners','Element-owner permits at most one semantic owner.',child.path,'Repair the conflicting native composite/opposite links;visual containment does not choose an owner.',child.identity));
      else if(owners.size===1)this.#owners.set(key(child.identity),[...owners.values()][0]!);
      else if(!this.#subtype(child.element.metaclass,'Package'))diagnostics.push(issue('Element-has_owner',`Native '${child.element.metaclass}' must be owned;only top-level Packages have the root exception.`,child.path,'Supply a valid native containment link rather than a drawing parent.',child.identity));
    }
    // UML 2.5.1 Element-not_own_self. Use an explicit stack so deep legal
    // ownership chains do not inherit the JavaScript call stack limit.
    const colors=new Map<string,number>();
    for(const start of this.#elements.keys()){
      if(colors.get(start)===2)continue;
      const stack:{id:string;next:number}[]=[{id:start,next:0}];colors.set(start,1);
      while(stack.length){
        this.#consumeWork?.();
        const frame=stack.at(-1)!,edges=this.#edges.get(frame.id)??[];
        if(frame.next>=edges.length){colors.set(frame.id,2);stack.pop();continue;}
        const edge=edges[frame.next++]!,target=key(edge.child);
        if(colors.get(target)===1){diagnostics.push(issue('Element-not_own_self','A semantic ownership cycle reaches an element from itself.',edge.path,'Remove the cyclic containment link;allOwnedElements is a native transitive relation.',edge.child));break;}
        if(colors.get(target)!==2){colors.set(target,1);stack.push({id:target,next:0});}
      }
      if(diagnostics.some(d=>d.code==='Element-not_own_self'))break;
    }
    // Derived owner/ownedElement are assertions about the base relations.
    // Adding edges from these values would let a read-only union invent an owner.
    for (const assertion of assertions) {
      this.#consumeWork?.();
      const expected=this.#derivedOwnership(assertion.subject,assertion.property);
      if(expected===undefined){diagnostics.push(issue('ownership-derivation-unavailable',`Ownership derivation '${assertion.property.definition.id}' is not implemented.`,assertion.path,'Use the native base containment data;an unimplemented query is not unspecified behavior.',assertion.subject,'unsupported-capability'));continue;}
      const actualSet=new Set(assertion.values.map(key)),expectedSet=new Set(expected.map(key));
      if(actualSet.size!==expectedSet.size||[...actualSet].some(id=>!expectedSet.has(id)))diagnostics.push(issue('derived-ownership-mismatch',`Serialized '${assertion.property.name}' disagrees with native base ownership.`,assertion.path,'Correct the base/native derived values;read-only unions cannot invent ownership.',assertion.subject));
    }
    if(diagnostics.length)throw new SemanticDataError(diagnostics);
    for(const edges of this.#edges.values())immutableData(edges);
    Object.freeze(this);
  }
  #feature(metaclass:string,name:string):MetamodelProperty|undefined{
    let map=this.#features.get(metaclass);
    if(!map){
      const mutable=new Map<string,MetamodelProperty[]>();
      const properties=this.#catalog.properties(metaclass);this.#contextProperties.set(metaclass,properties);
      for(const p of properties){const group=mutable.get(p.name)??[];group.push(p);mutable.set(p.name,group);}
      map=mutable;this.#features.set(metaclass,map);
    }
    const candidates=map.get(name);return candidates?.length===1?candidates[0]:undefined;
  }
  #contributes(source:string,target:string):boolean{
    const cacheKey=JSON.stringify([source,target]);
    const cached=this.#contributionCache.get(cacheKey);if(cached!==undefined)return cached;
    const queue=[source],seen=new Set<string>();
    for(let i=0;i<queue.length;i++){this.#consumeWork?.();
      const id=queue[i]!;if(id===target){this.#contributionCache.set(cacheKey,true);return true;}if(seen.has(id))continue;seen.add(id);
      const property=this.#catalog.propertyById(id);queue.push(...property.subsets,...property.redefines);
    }
    this.#contributionCache.set(cacheKey,false);return false;
  }
  #subtype(type:string,parent:string):boolean{
    const id=JSON.stringify([type,parent]);let result=this.#subtypes.get(id);
    if(result===undefined){result=this.#catalog.isSubtypeOf(type,parent);this.#subtypes.set(id,result);}return result;
  }
  #redefines(source:string,target:string):boolean{
    const queue=[source],seen=new Set<string>();
    for(let i=0;i<queue.length;i++){this.#consumeWork?.();const id=queue[i]!;if(id===target)return true;if(seen.has(id))continue;seen.add(id);queue.push(...this.#catalog.propertyById(id).redefines);}
    return false;
  }
  #baseComposites(property:MetamodelProperty):readonly MetamodelProperty[]{
    if(!property.derived)return [property];
    if(property.derivedUnion)return [];
    const queue=[...property.subsets,...property.redefines],seen=new Set<string>(),result:MetamodelProperty[]=[];
    for(let i=0;i<queue.length;i++){this.#consumeWork?.();
      const id=queue[i]!;if(seen.has(id))continue;seen.add(id);const p=this.#catalog.propertyById(id);
      if(p.composite&&!p.derived)result.push(p);else queue.push(...p.subsets,...p.redefines);
    }
    return result;
  }
  #addEdge(owner:UmlModelIdentity,child:UmlModelIdentity,property:MetamodelProperty,path:string,diagnostics:SemanticDiagnostic[]):void{
    this.#consumeWork?.();
    const parent=this.#elements.get(key(owner))!,target=this.#elements.get(key(child))!;
    this.#feature(parent.element.metaclass,property.name);
    const applicable=this.#contextProperties.get(parent.element.metaclass)!.filter(p=>this.#redefines(p.definition.id,property.definition.id));
    const effective=applicable.length===1?applicable[0]:undefined;
    const type=effective?.typeReference;
    if(!effective||!type||!this.#subtype(target.element.metaclass,type)){
      diagnostics.push(issue('ownership-type-mismatch',`Containment '${property.definition.id}' cannot own '${target.element.metaclass}' in '${parent.element.metaclass}'.`,path,'Use the native kind-specific ownership role and compatible target metaclass.',child));return;
    }
    property=effective;
    for(const oppositeId of property.opposites){
      const opposite=this.#catalog.propertyById(oppositeId);
      if(opposite.derived)continue;
      const targetField=this.#feature(target.element.metaclass,opposite.name);
      if(!targetField||!this.#contributes(targetField.definition.id,oppositeId))continue;
      const declared=target.element.properties[targetField.name];
      if(declared&&!declared.some(a=>a&&typeof a==='object'&&'ref'in a&&key({resource:a.resource??child.resource,ref:a.ref})===key(owner)))diagnostics.push(issue('opposite-ownership-conflict',`Explicit '${targetField.name}' conflicts with '${property.definition.id}'.`,path,'Repair both sides of the native association;an inverse link cannot silently replace ownership.',child));
    }
    const edges=this.#edges.get(key(owner))??[];
    if(!edges.some(e=>key(e.child)===key(child)&&e.propertyId===property.definition.id))edges.push({owner,child,propertyId:property.definition.id,path});
    this.#edges.set(key(owner),edges);
  }
  #derivedOwnership(subject:UmlModelIdentity,property:MetamodelProperty):readonly UmlModelIdentity[]|undefined{
    if(property.definition.id==='Element-owner'){
      const owner=this.#owners.get(key(subject));return owner?[owner]:[];
    }
    if(!property.composite&&property.derivedUnion){
      const inverse=property.opposites.map(id=>this.#catalog.propertyById(id)).filter(p=>p.composite),owner=this.#owners.get(key(subject));
      if(inverse.length){if(!owner)return[];const edges=this.#edges.get(key(owner))??[];return edges.some(e=>key(e.child)===key(subject)&&inverse.some(p=>this.#contributes(e.propertyId,p.definition.id)))?[owner]:[];}
    }
    if(!property.composite)return undefined;
    const edges=this.#edges.get(key(subject))??[];
    if(property.definition.id==='Element-ownedElement')return edges.map(e=>e.child);
    if(property.derivedUnion)return edges.filter(e=>this.#contributes(e.propertyId,property.definition.id)).map(e=>e.child);
    const type=property.typeReference;
    if(!type)return undefined;
    return edges.filter(e=>property.subsets.some(parent=>this.#contributes(e.propertyId,parent))&&this.#subtype(this.#elements.get(key(e.child))!.element.metaclass,type)).map(e=>e.child);
  }
  #identity(reference:UmlModelReference,fromResourceUri?:string):UmlModelIdentity{
    this.#consumeWork?.();
    const found=this.#references.resolve(reference,fromResourceUri);
    if(!found.ok)throw new SemanticDataError([found.diagnostic]);
    return immutableData({resource:found.target.resource,ref:found.target.ref});
  }
  ownerOf(reference:UmlModelReference,fromResourceUri?:string):UmlModelIdentity|undefined{
    return this.#owners.get(key(this.#identity(reference,fromResourceUri)));
  }
  ownedElements(reference:UmlModelReference,fromResourceUri?:string):readonly UmlModelIdentity[]{
    const edges=this.#edges.get(key(this.#identity(reference,fromResourceUri)))??[];
    return immutableData([...new Map(edges.map(e=>{this.#consumeWork?.();return[key(e.child),e.child]as const;})).values()]);
  }
  allOwnedElements(reference:UmlModelReference,fromResourceUri?:string):readonly UmlModelIdentity[]{
    const first=this.#identity(reference,fromResourceUri),queue=[first],seen=new Map<string,UmlModelIdentity>();
    for(let i=0;i<queue.length;i++)for(const child of this.ownedElements(queue[i]!))if(!seen.has(key(child))){seen.set(key(child),child);queue.push(child);}
    return immutableData([...seen.values()]);
  }
}
