/** Shared source-bound query algorithms. Adapters supply native graph access;
 * this layer never constructs a reference/classifier index or executes model code. */
export interface ClassifierInterfaceAccess {
  is(id:string,metaclass:string):boolean;
  parents(id:string):Iterable<string>;
  dependencies(id:string,used:boolean):Iterable<string>;
  endpoints(dependency:string,used:boolean):Iterable<string>;
  spend(id:string):void;
  cycle(id:string):Error;
}
export function classifierAncestors(root:string,access:Pick<ClassifierInterfaceAccess,'parents'|'spend'|'cycle'>):Set<string>{
  const seen=new Set<string>(),edges=new Map<string,readonly string[]>();
  const parents=(id:string)=>{let p=edges.get(id);if(!p){p=[...access.parents(id)];edges.set(id,p);}return p;};
  const queue=[...parents(root)];
  for(let at=0;at<queue.length;at++){const id=queue[at]!;access.spend(id);if(seen.has(id))continue;seen.add(id);queue.push(...parents(id));}
  // Preserve breadth-first set order while checking the reachable graph for
  // cycles,including a cycle in an ancestor that does not return to root.
  const active=new Set<string>(),done=new Set<string>(),stack:[string,boolean][]=[[root,false]];
  while(stack.length){const[id,exit]=stack.pop()!;access.spend(id);if(exit){active.delete(id);done.add(id);continue;}if(active.has(id))throw access.cycle(id);if(done.has(id))continue;active.add(id);stack.push([id,true]);for(const p of [...parents(id)].reverse())stack.push([p,false]);}
  return seen;
}
export function classifierInterfaceSet(root:string,used:boolean,inherited:boolean,access:ClassifierInterfaceAccess):Set<string>{
  const result=new Set<string>(),nodes=[root,...(inherited?classifierAncestors(root,access):[])];
  for(const id of nodes){
    access.spend(id);
    for(const dependency of access.dependencies(id,used)){
      access.spend(id);if(!access.is(dependency,used?'Usage':'Realization'))continue;
      const endpoints=[...access.endpoints(dependency,used)];let allInterfaces=true;
      for(const endpoint of endpoints){access.spend(id);if(!access.is(endpoint,'Interface')){allInterfaces=false;break;}}
      if(allInterfaces)for(const endpoint of endpoints){access.spend(id);result.add(endpoint);}
    }
  }
  return result;
}
export function basicPortInterfaceSet(type:string|undefined,required:boolean,access:{is(id:string,metaclass:string):boolean;contracts(id:string,used:boolean):Iterable<string>;spend():void;invalid(required:boolean):Error}):Set<string>{
  access.spend();if(type===undefined)throw access.invalid(required);access.spend();
  if(!required&&access.is(type,'Interface'))return new Set([type]);
  if(!access.is(type,'Classifier'))throw access.invalid(required);
  const result=new Set<string>();for(const id of access.contracts(type,required)){access.spend();result.add(id);}return result;
}
