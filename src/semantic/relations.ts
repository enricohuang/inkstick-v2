import {nativeWorkConsumer} from './native-work.js';
import {nativeDefault} from './defaults.js';
import {nativeBehaviorContext} from './behavior-context.js';
import {getUmlMetamodelCatalog,MetamodelCatalogError,type MetamodelProperty,type UmlMetamodelCatalog} from './catalog.js';
import {immutableData} from './immutable.js';
import {basicPortInterfaceSet,classifierInterfaceSet,type ClassifierInterfaceAccess} from './interface-queries.js';
import {NativeStoredPropertyIndex} from './properties.js';
import {SemanticDataError,SemanticReferenceIndex,type SemanticDiagnostic,type UmlModelDocument,type UmlModelElement,type UmlModelReference} from './resources.js';
import type {UmlModelIdentity} from './ownership.js';

interface Node {readonly identity:UmlModelIdentity;readonly element:UmlModelElement;readonly path:string;}
interface Fact {readonly subject:string;readonly property:string;readonly target:string;}
interface Assertion {readonly subject:string;readonly property:MetamodelProperty;readonly values:ReadonlySet<string>;}
interface DeferredFailure {readonly subject:string;readonly property:MetamodelProperty;readonly diagnostics:readonly SemanticDiagnostic[];}
const key=(identity:UmlModelIdentity)=>JSON.stringify([identity.resource,identity.ref]);
const escape=(name:string)=>name.replaceAll('~','~0').replaceAll('/','~1');
const filters=[
  {property:'Package-nestedPackage',base:'Package-packagedElement',context:'Package',type:'Package'},
  {property:'Package-ownedType',base:'Package-packagedElement',context:'Package',type:'Type'},
  {property:'Package-ownedStereotype',base:'Package-packagedElement',context:'Package',type:'Stereotype'},
  {property:'EncapsulatedClassifier-ownedPort',base:'StructuredClassifier-ownedAttribute',context:'EncapsulatedClassifier',type:'Port'},
]as const;
const portDerivations=new Set(['Port-provided','Port-required']);
const implementedDerivations=new Set(['NamedElement-clientDependency','ConnectableElement-end','Vertex-incoming','Vertex-outgoing','Association-endType','Property-opposite','Operation-type','EnumerationLiteral-classifier','Behavior-context',...portDerivations]);

/** Native reference membership facts;ordered sequences and other derivations
 * remain separate. Queries reject incomplete derivations rather than returning
 * a partial set as a complete answer.
 */
export class NativeReferenceRelations {
  readonly document:UmlModelDocument;
  readonly capabilities=immutableData({referenceSets:true,associationEndNavigation:true,opposites:true,subsetImplications:true,contextualRedefinitions:true,directedEndpoints:true,portInterfaceReferences:true,deferredQueryFailures:true,orderedProjection:false,fullModelValidation:false}as const);
  readonly maxFacts:number;
  readonly maxDerivationSteps:number;
  #catalog:UmlMetamodelCatalog;
  #references:SemanticReferenceIndex;
  #nodes=new Map<string,Node>();
  #properties=new Map<string,MetamodelProperty>();
  #contextProperties=new Map<string,readonly MetamodelProperty[]>();
  #effective=new Map<string,Map<string,string>>();
  #facts=new Map<string,Map<string,Set<string>>>();
  #queue:Fact[]=[];
  #contributions=new Map<string,boolean>();
  #unavailable=new Map<string,readonly string[]>();
  #subtypes=new Map<string,boolean>();
  #roleUnavailable=new Map<string,readonly string[]>();
  #roleContributions=new Map<string,number>();
  #roleContexts?:ReadonlyMap<string,readonly MetamodelProperty[]>;
  #possibleEffective?:ReadonlyMap<string,ReadonlySet<string>>;
  #deferred=new Map<string,DeferredFailure>();
  #consumeWork?:()=>void;
  constructor(document:UmlModelDocument,options:{readonly maxFacts?:number;readonly maxDerivationSteps?:number;readonly consumeWork?:()=>void}={}){
    this.#consumeWork=nativeWorkConsumer(options.consumeWork);
    this.maxFacts=options.maxFacts??100000;
    if(!Number.isSafeInteger(this.maxFacts)||this.maxFacts<1)throw new SemanticDataError([{severity:'error',category:'malformed-transport',code:'invalid-reference-fact-budget',path:'',message:'Reference fact budget must be a positive safe integer.',hint:'Supply maxFacts as an explicit positive work limit.'}]);
    this.maxDerivationSteps=options.maxDerivationSteps??this.maxFacts;
    if(!Number.isSafeInteger(this.maxDerivationSteps)||this.maxDerivationSteps<1)throw new SemanticDataError([{severity:'error',category:'malformed-transport',code:'invalid-reference-derivation-work-budget',path:'',message:'Reference derivation work budget must be a positive safe integer.',hint:'Supply maxDerivationSteps as an explicit positive work limit.'}]);
    const stored=new NativeStoredPropertyIndex(document,{consumeWork:this.#consumeWork});stored.assertStoredProperties();this.document=stored.document;
    this.#catalog=getUmlMetamodelCatalog(this.document.umlVersion);this.#references=new SemanticReferenceIndex(this.document);
    for(const[ri,resource]of this.document.resources.entries())for(const[ei,element]of resource.elements.entries()){
      this.#consumeWork?.();const identity=immutableData({resource:resource.uri,ref:element.id});
      this.#nodes.set(key(identity),{identity,element,path:`/resources/${ri}/elements/${ei}`});
      if(!this.#contextProperties.has(element.metaclass)){
        const properties=this.#catalog.properties(element.metaclass),effective=new Map<string,string>();
        this.#contextProperties.set(element.metaclass,properties);
        for(const property of properties){
          const queue=[property.definition.id],seen=new Set<string>();
          for(let i=0;i<queue.length;i++){this.#consumeWork?.();
            const id=queue[i]!;if(seen.has(id))continue;seen.add(id);
            effective.set(id,property.definition.id);queue.push(...this.#property(id).redefines);
          }
        }
        this.#effective.set(element.metaclass,effective);
      }
    }
    const assertions:Assertion[]=[];
    for(const[subject,node]of this.#nodes)for(const[name,values]of Object.entries(node.element.properties)){
      const property=this.#catalog.property(node.element.metaclass,name);
      if(!this.#isReference(property))continue;
      const targets=new Set<string>();
      for(const atom of values){
        const reference=atom as UmlModelReference;
        const resolved=this.#references.resolve(reference,node.identity.resource);
        if(!resolved.ok)throw new SemanticDataError([resolved.diagnostic]);
        const target=key(resolved.target);targets.add(target);
        if(!property.derived)this.#add(subject,property.definition.id,target);
      }
      assertions.push({subject,property,values:targets});
    }
    // Subsets, redefinitions and opposites add membership monotonically.
    // The queue visits each fact once, even when native roles imply each other.
    let at = 0;
    const drain = () => {
      for(;at<this.#queue.length;at++){
        const fact=this.#queue[at]!,property=this.#property(fact.property);
        for(const parent of [...property.subsets,...property.redefines])this.#add(fact.subject,parent,fact.target);
        for(const opposite of property.opposites)this.#add(fact.target,opposite,fact.subject);
        for(const filter of filters)if(fact.property===filter.base&&this.#subtype(this.#nodes.get(fact.subject)!.element.metaclass,filter.context)&&this.#subtype(this.#nodes.get(fact.target)!.element.metaclass,filter.type))this.#add(fact.subject,filter.property,fact.target);
        // These membership/type joins are monotone and establish no order.
        if(fact.property==='Association-memberEnd')for(const type of this.#values(fact.target,'TypedElement-type'))this.#add(fact.subject,'Association-endType',type);
        if(fact.property==='TypedElement-type')for(const association of this.#values(fact.subject,'Property-association'))this.#add(association,'Association-endType',fact.target);
        // Both pinned editions define classifier() as result = (enumeration).
        if(fact.property==='EnumerationLiteral-enumeration')this.#add(fact.subject,'EnumerationLiteral-classifier',fact.target);
      }
    };
    drain();
    // Operation-type and Operation-at_most_one_return in the normative UML
    // artifacts depend on complete parameter membership. A multi-return model
    // cannot supply a single derived return type.
    for(const [subject,node]of this.#nodes)if(this.#subtype(node.element.metaclass,'Operation')){
      const returns=[...this.#values(subject,'Operation-ownedParameter')].filter(id=>{
        const parameter=this.#nodes.get(id)!;
        return (parameter.element.properties.direction?.[0]??nativeDefault(this.#catalog.property(parameter.element.metaclass,'direction'),this.#catalog))==='return';
      });
      if(returns.length>1)throw new SemanticDataError([this.#issue(subject,this.#property('Operation-ownedParameter'),'Operation-at_most_one_return','An Operation may own at most one return Parameter;no arbitrary derived type was selected.')]);
      if(returns[0])for(const type of this.#values(returns[0],'TypedElement-type'))this.#add(subject,'Operation-type',type);
    }
    drain();
    // The normative Property-opposite derivation depends on the final count
    // of Association-memberEnd. Computing during inference could leave a
    // stale pair when the third end arrives.
    for(const[subject,node]of this.#nodes)if(this.#subtype(node.element.metaclass,'Association')){
      const ends=[...this.#values(subject,'Association-memberEnd')];
      if(ends.length===2){this.#add(ends[0]!,'Property-opposite',ends[1]!);this.#add(ends[1]!,'Property-opposite',ends[0]!);}
    }
    drain();
    // The pinned Port fields and their passive inverses cannot feed Type,
    // Generalization or Dependency inputs. Evaluate after stable base closure.
    let derivationSteps=0;
    const spend=(id:string,field='TypedElement-type')=>{this.#consumeWork?.();if(++derivationSteps>this.maxDerivationSteps)throw new SemanticDataError([this.#issue(id,this.#property(field),'reference-derivation-work-budget-exhausted','Reference derivation exceeded its '+this.maxDerivationSteps+'-step budget.','inconclusive')]);};
    let contextOrigin:string|undefined;const contexts=new Map<string,string|undefined>(),contextGraph={
      owner:(id:string)=>[...this.#values(id,'Element-owner')][0],
      behavior:(id:string)=>this.#subtype(this.#nodes.get(id)!.element.metaclass,'Behavior'),
      behavioredClassifier:(id:string)=>this.#subtype(this.#nodes.get(id)!.element.metaclass,'BehavioredClassifier'),
      nestedClassifier:(id:string)=>this.#values(id,'A_nestedClassifier_nestingClass-nestingClass').size!==0,
      spend:(id:string)=>spend(contextOrigin??id,'Behavior-context'),
      cycle:(id:string)=>new SemanticDataError([this.#issue(id,this.#property('Element-owner'),'Element-not_own_self','Cyclic ownership cannot establish a native Behavior context.')]),
    };
    for(const[subject,node]of this.#nodes)if(this.#subtype(node.element.metaclass,'Behavior')){contextOrigin=subject;const context=nativeBehaviorContext(subject,contextGraph,contexts);if(context)this.#add(subject,'Behavior-context',context);}
    drain();
    const interfaces:ClassifierInterfaceAccess={
      is:(id,type)=>this.#subtype(this.#nodes.get(id)!.element.metaclass,type),
      parents:id=>[...this.#values(id,'Classifier-generalization')].flatMap(gen=>[...this.#values(gen,'Generalization-general')]),
      dependencies:(id,used)=>this.#values(id,used?'A_supplier_supplierDependency-supplierDependency':'NamedElement-clientDependency'),
      endpoints:(id,used)=>this.#values(id,used?'Dependency-client':'Dependency-supplier'),spend,
      cycle:id=>new SemanticDataError([this.#issue(id,this.#property('Classifier-generalization'),'Classifier-no_cycles_in_generalization','A model Classifier is one of its own transitive general classifiers.')]),
    };
    for(const[subject,node]of this.#nodes)if(this.#subtype(node.element.metaclass,'Port')){
      const type=[...this.#values(subject,'TypedElement-type')][0],conjugated=(node.element.properties.isConjugated?.[0]??nativeDefault(this.#catalog.property(node.element.metaclass,'isConjugated'),this.#catalog))===true;
      for(const field of ['provided','required']as const){
        const property=this.#property('Port-'+field),required=(field==='required')!==conjugated;
        try{
          const values=basicPortInterfaceSet(type,required,{is:interfaces.is,contracts:(id,used)=>classifierInterfaceSet(id,used,true,interfaces),spend:()=>spend(subject),invalid:required=>new SemanticDataError([this.#issue(subject,this.#property('TypedElement-type'),required?'Port-basicRequired-spec':'Port-basicProvided-spec','Native null or non-Classifier Port Type makes the OCL receiver/cast query invalid.')])});
          for(const target of values)this.#add(subject,property.definition.id,target);
        }catch(error){if(!(error instanceof SemanticDataError))throw error;if(error.diagnostics.some(d=>d.category==='inconclusive'))throw error;this.#defer(subject,property,error.diagnostics);}
      }
    }
    drain();
    const diagnostics:SemanticDiagnostic[]=[];
    for(const assertion of assertions){
      const known=this.#values(assertion.subject,assertion.property.definition.id),unavailable=this.#missingDerivations(assertion.subject,assertion.property);
      const mismatch=[...known].some(v=>!assertion.values.has(v))||(!unavailable.length&&[...assertion.values].some(v=>!known.has(v)));
      if(portDerivations.has(assertion.property.definition.id)){
        // Keep these field-local failures queryable by their original source
        // predicates;the independent Port facet validates them even uncalled.
        if(mismatch)this.#defer(assertion.subject,assertion.property,[this.#issue(assertion.subject,assertion.property,assertion.property.definition.id+'.1-spec','Stored Port Interface assertions contradict the native derivation.')]);
      }else if(mismatch)diagnostics.push(this.#issue(assertion.subject,assertion.property,assertion.property.definition.id==='Behavior-context'?'Behavior-context.1-spec':'native-reference-inconsistency',`Stored '${assertion.property.definition.id}' contradicts native opposite/subset/derivation facts.`));
    }
    for(const[subject,node]of this.#nodes)for(const property of this.#contextProperties.get(node.element.metaclass)!){
      if(!this.#isReference(property)||this.#missingDerivations(subject,property).length)continue;
      const count=this.#values(subject,property.definition.id).size;
      if(count<property.lower||(property.upper!=='*'&&count>property.upper))diagnostics.push(this.#issue(subject,property,'native-reference-cardinality',`Resolved '${property.definition.id}' requires ${property.lower}..${property.upper} distinct references;received ${count}.`));
    }
    if(diagnostics.length)throw new SemanticDataError(diagnostics);
    Object.freeze(this);
  }
  get factCount():number{return this.#queue.length;}
  #defer(subject:string,property:MetamodelProperty,diagnostics:readonly SemanticDiagnostic[]):void{
    const id=JSON.stringify([subject,property.definition.id]);if(!this.#deferred.has(id))this.#deferred.set(id,immutableData({subject,property,diagnostics}));
  }
  #property(id:string):MetamodelProperty{
    let property=this.#properties.get(id);if(!property){property=this.#catalog.propertyById(id);this.#properties.set(id,property);}return property;
  }
  #isReference(property:MetamodelProperty):boolean{
    return !!property.typeReference&&this.#catalog.definitions(property.typeReference).some(d=>d.kind==='Class');
  }
  #subtype(type:string,parent:string):boolean{
    const id=JSON.stringify([type,parent]);let result=this.#subtypes.get(id);
    if(result===undefined){result=this.#catalog.isSubtypeOf(type,parent);this.#subtypes.set(id,result);}return result;
  }
  #issue(subject:string,property:MetamodelProperty,code:string,message:string,category:SemanticDiagnostic['category']='invalid-model'):SemanticDiagnostic{
    const node=this.#nodes.get(subject)!;
    return {severity:'error',category,code,message,path:node.path+'/properties/'+escape(property.name),resourceUri:node.identity.resource,elementId:node.identity.ref,hint:category==='inconclusive'?'Increase an explicit work budget or reduce the selected resource graph;no complete result was published.':category==='unsupported-capability'?'Use an implemented native query;an unavailable derivation is not an empty set.':'Repair concrete native roles or their assertions;opposites/subsets and contextual redefinitions must agree.'};
  }
  #add(subject:string,propertyId:string,target:string):void{
    this.#consumeWork?.();
    const node=this.#nodes.get(subject)!,child=this.#nodes.get(target)!;
    const effective=this.#effective.get(node.element.metaclass)!.get(propertyId)??propertyId,property=this.#property(effective);
    if(!property.typeReference||!this.#isReference(property)||!this.#subtype(child.element.metaclass,property.typeReference))throw new SemanticDataError([this.#issue(subject,property,'native-implied-reference-type',`Implied '${property.definition.id}' cannot reference '${child.element.metaclass}' in '${node.element.metaclass}'.`)]);
    const owner=property.definition.owner;
    if(owner&&this.#catalog.definitions(owner).some(d=>d.kind==='Class')&&!this.#subtype(node.element.metaclass,owner))throw new SemanticDataError([this.#issue(subject,property,'native-implied-reference-context',`Implied '${property.definition.id}' does not apply to '${node.element.metaclass}'.`)]);
    const roles=this.#facts.get(subject)??new Map<string,Set<string>>(),values=roles.get(propertyId)??new Set<string>();
    if(values.has(target))return;
    if(this.#queue.length>=this.maxFacts)throw new SemanticDataError([this.#issue(subject,property,'reference-fact-budget-exhausted',`Native reference inference reached its explicit ${this.maxFacts}-fact budget.`,'inconclusive')]);
    values.add(target);roles.set(propertyId,values);this.#facts.set(subject,roles);this.#queue.push({subject,property:propertyId,target});
    if(effective!==propertyId)this.#add(subject,effective,target);
  }
  #values(subject:string,propertyId:string):ReadonlySet<string>{this.#consumeWork?.();return this.#facts.get(subject)?.get(propertyId)??new Set<string>();}
  #contributes(source:string,target:string):boolean{
    const cacheKey=JSON.stringify([source,target]),cached=this.#contributions.get(cacheKey);if(cached!==undefined)return cached;
    const queue=[source],seen=new Set<string>();
    for(let i=0;i<queue.length;i++){this.#consumeWork?.();
      const id=queue[i]!;if(id===target){this.#contributions.set(cacheKey,true);return true;}if(seen.has(id))continue;seen.add(id);
      const property=this.#property(id);queue.push(...property.subsets,...property.redefines);
    }
    this.#contributions.set(cacheKey,false);return false;
  }
  #missingDerivations(subject:string,property:MetamodelProperty):readonly string[]{
    const type=this.#nodes.get(subject)!.element.metaclass,cacheKey=JSON.stringify([type,property.definition.id]),cached=this.#unavailable.get(cacheKey);if(cached)return cached;
    const missing=this.#contextProperties.get(type)!.filter(candidate=>this.#isReference(candidate)&&candidate.derived&&!candidate.derivedUnion&&!implementedDerivations.has(candidate.definition.id)&&!filters.some(f=>f.property===candidate.definition.id)&&this.#contributes(candidate.definition.id,property.definition.id)).map(p=>p.definition.id);
    this.#unavailable.set(cacheKey,missing);return missing;
  }
  #node(reference:UmlModelReference,fromResourceUri?:string):string{
    this.#consumeWork?.();
    const result=this.#references.resolve(reference,fromResourceUri);if(!result.ok)throw new SemanticDataError([result.diagnostic]);return key(result.target);
  }
  /** Fixed metamodel dependencies,with parity identifying the fact subject. */
  #roleContributionMask(source:string,target:string):number{
    const cacheKey=JSON.stringify([source,target]),cached=this.#roleContributions.get(cacheKey);if(cached!==undefined)return cached;
    if(!this.#possibleEffective){
      const effective=new Map<string,Set<string>>();
      for(const map of this.#effective.values())for(const [id,actual]of map){const set=effective.get(id)??new Set<string>();set.add(actual);effective.set(id,set);}
      this.#possibleEffective=effective;
    }
    const queue:[string,boolean][]=[[source,false]],seen=new Set<string>();let mask=0;
    for(let at=0;at<queue.length;at++){
      const [id,reversed]=queue[at]!,state=JSON.stringify([id,reversed]);if(seen.has(state))continue;seen.add(state);
      if(id===target)mask|=reversed?2:1;
      const p=this.#property(id);
      for(const next of [...p.subsets,...p.redefines,...(this.#possibleEffective.get(id)??[])])queue.push([next,reversed]);
      for(const other of p.opposites)queue.push([other,!reversed]);
    }
    this.#roleContributions.set(cacheKey,mask);return mask;
  }
  #missingRoleDerivations(subject:string,property:MetamodelProperty):readonly string[]{
    const type=this.#nodes.get(subject)!.element.metaclass,cacheKey=JSON.stringify([type,property.definition.id]),cached=this.#roleUnavailable.get(cacheKey);if(cached)return cached;
    if(!this.#roleContexts){
      const contexts=new Map<string,readonly MetamodelProperty[]>();
      for(const [context,fields]of this.#contextProperties){
        const all=new Map([...fields,...this.#catalog.associationEnds(context)].map(p=>[p.definition.id,p]));
        contexts.set(context,[...all.values()].filter(p=>this.#isReference(p)&&p.derived&&!p.derivedUnion&&!implementedDerivations.has(p.definition.id)&&!filters.some(f=>f.property===p.definition.id)));
      }
      this.#roleContexts=contexts;
    }
    const missing=new Set(this.#missingDerivations(subject,property));
    for(const [context,properties]of this.#roleContexts)for(const candidate of properties){
      const mask=this.#roleContributionMask(candidate.definition.id,property.definition.id);
      if((mask&1&&context===type)||(mask&2&&candidate.typeReference&&this.#subtype(type,candidate.typeReference)))missing.add(candidate.definition.id);
    }
    const result=immutableData([...missing]);this.#roleUnavailable.set(cacheKey,result);return result;
  }
  #referenceValues(subject:string,property:MetamodelProperty,role:boolean):readonly UmlModelIdentity[]{
    this.#consumeWork?.();
    if(!this.#isReference(property))throw new SemanticDataError([this.#issue(subject,property,'native-reference-field-required',"'"+property.definition.id+"' is not a reference-valued property.",'unsupported-capability')]);
    const missing=role?this.#missingRoleDerivations(subject,property):this.#missingDerivations(subject,property);
    if(missing.length)throw new SemanticDataError([this.#issue(subject,property,'native-reference-derivation-unavailable','Complete '+property.definition.id+' requires unimplemented derivations: '+missing.join(', ')+'.','unsupported-capability')]);
    const failures:SemanticDiagnostic[]=[];
    for(const failure of this.#deferred.values()){
      this.#consumeWork?.();
      const mask=role?this.#roleContributionMask(failure.property.definition.id,property.definition.id):this.#contributes(failure.property.definition.id,property.definition.id)?1:0;
      if((mask&1&&subject===failure.subject)||(mask&2&&failure.property.typeReference&&this.#subtype(this.#nodes.get(subject)!.element.metaclass,failure.property.typeReference)))failures.push(...failure.diagnostics);
    }
    if(failures.length)throw new SemanticDataError(failures);
    const values=this.#values(subject,property.definition.id);
    if(role&&(values.size<property.lower||(property.upper!=='*'&&values.size>property.upper)))throw new SemanticDataError([this.#issue(subject,property,'native-reference-cardinality','Resolved association end '+property.definition.id+' requires '+property.lower+'..'+property.upper+' distinct references;received '+values.size+'.')]);
    return immutableData([...values].map(id=>{this.#consumeWork?.();return this.#nodes.get(id)!.identity;}));
  }
  /** Read-only role navigation;exact source IDs disambiguate repeated names. */
  associationEndSet(reference:UmlModelReference,nameOrId:string,fromResourceUri?:string):readonly UmlModelIdentity[]{
    const subject=this.#node(reference,fromResourceUri),node=this.#nodes.get(subject)!;
    let property:MetamodelProperty;
    try{property=this.#catalog.associationEnd(node.element.metaclass,nameOrId);}
    catch(error){
      if(!(error instanceof MetamodelCatalogError))throw error;
      throw new SemanticDataError([{severity:'error',category:'unsupported-capability',code:error.code==='ambiguous-property'?'ambiguous-native-association-end':'unknown-native-association-end',message:error.message,path:node.path+'/properties/'+escape(nameOrId),resourceUri:node.identity.resource,elementId:node.identity.ref,hint:'Use a source-context-compatible role name or its exact source end ID;no guessed role is returned.'}]);
    }
    return this.#referenceValues(subject,property,true);
  }
  referenceSet(reference:UmlModelReference,name:string,fromResourceUri?:string):readonly UmlModelIdentity[]{
    const subject=this.#node(reference,fromResourceUri),node=this.#nodes.get(subject)!;
    let property:MetamodelProperty;
    try{property=this.#catalog.property(node.element.metaclass,name);}
    catch(error){
      if(!(error instanceof MetamodelCatalogError))throw error;
      if(error.code==='unknown-definition'){
        try{this.#catalog.associationEnd(node.element.metaclass,name);return this.associationEndSet(reference,name,fromResourceUri);}
        catch(roleError){
          if(roleError instanceof SemanticDataError)throw roleError;
          if(roleError instanceof MetamodelCatalogError&&roleError.code==='ambiguous-property')return this.associationEndSet(reference,name,fromResourceUri);
          if(!(roleError instanceof MetamodelCatalogError))throw roleError;
        }
      }
      throw new SemanticDataError([{severity:'error',category:'unsupported-capability',code:'unknown-native-reference-property',message:error.message,path:node.path+'/properties/'+escape(name),resourceUri:node.identity.resource,elementId:node.identity.ref,hint:'Use an unambiguous native field or association role from the selected catalog.'}]);
    }
    return this.#referenceValues(subject,property,false);
  }
  /** Exact property navigation retains the actual contextual redefinition. */
  referencePropertySet(reference:UmlModelReference,propertyId:string,fromResourceUri?:string):readonly UmlModelIdentity[]{
    const subject=this.#node(reference,fromResourceUri),node=this.#nodes.get(subject)!,effective=this.#effective.get(node.element.metaclass)?.get(propertyId);
    if(!effective)throw new SemanticDataError([{severity:'error',category:'unsupported-capability',code:'native-reference-property-context-unavailable',path:node.path,resourceUri:node.identity.resource,elementId:node.identity.ref,message:'Property '+propertyId+' has no effective definition in this native context.',hint:'Use an applicable exact native property ID;cast views never create new source properties.'}]);
    return this.#referenceValues(subject,this.#property(effective),false);
  }
  directedEndpoints(reference:UmlModelReference,fromResourceUri?:string):{readonly sources:readonly UmlModelIdentity[];readonly targets:readonly UmlModelIdentity[]}{
    const subject=this.#node(reference,fromResourceUri),node=this.#nodes.get(subject)!;
    if(!this.#subtype(node.element.metaclass,'DirectedRelationship'))throw new SemanticDataError([{severity:'error',category:'invalid-model',code:'not-a-directed-relationship',message:`'${node.element.metaclass}' is not a native DirectedRelationship.`,path:node.path+'/metaclass',resourceUri:node.identity.resource,elementId:node.identity.ref,hint:'Use the native relationship kind;an arrow-like label or a Transition does not establish DirectedRelationship typing.'}]);
    return immutableData({sources:this.referenceSet(node.identity,'source'),targets:this.referenceSet(node.identity,'target')});
  }
}
