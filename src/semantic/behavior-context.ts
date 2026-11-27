/** Native ownership/context graph only;no parser,layout or record dependencies. */
export interface BehaviorContextGraph {
  owner(id:string):string|undefined;
  behavior(id:string):boolean;
  behavioredClassifier(id:string):boolean;
  nestedClassifier(id:string):boolean;
  spend(id:string):void;
  cycle(id:string):Error;
}
/** 13.2 context with nested-Classifier exclusion and enclosing-Behavior fallback.
 * Publish cached values only after the whole dependency path has settled. */
export function nativeBehaviorContext(start:string,graph:BehaviorContextGraph,cache:Map<string,string|undefined>):string|undefined{
  const path:{behavior:string;enclosing:string}[]=[],active=new Set<string>();let current=start,result:string|undefined;
  while(true){
    graph.spend(current);if(cache.has(current)){result=cache.get(current);break;}
    if(active.has(current))throw graph.cycle(current);active.add(current);
    if(graph.nestedClassifier(current)){result=undefined;break;}
    const seen=new Set<string>([current]);let candidate=graph.owner(current);
    while(candidate!==undefined){graph.spend(candidate);if(seen.has(candidate))throw graph.cycle(candidate);seen.add(candidate);if(graph.behavioredClassifier(candidate))break;candidate=graph.owner(candidate);}
    if(candidate===undefined||!graph.behavior(candidate)){result=candidate;break;}
    path.push({behavior:current,enclosing:candidate});current=candidate;
  }
  cache.set(current,result);
  for(let at=path.length-1;at>=0;at--){const entry=path[at]!;result??=entry.enclosing;cache.set(entry.behavior,result);}
  return cache.get(start);
}
