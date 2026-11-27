import type {MetamodelProperty,UmlMetamodelCatalog} from './catalog.js';
import type {UmlModelAtom} from './resources.js';

/** Interpret reviewed native metadata defaults independently of transport. */
export function nativeDefault(property:MetamodelProperty,catalog:UmlMetamodelCatalog):UmlModelAtom|undefined {
  const literal=property.declaredDefault;if(!literal)return;
  switch(literal.kind){
    case 'LiteralBoolean':return literal.value===null?false:literal.value==='true';
    case 'LiteralInteger':return {integer:BigInt(literal.value??'0').toString()};
    case 'LiteralUnlimitedNatural':return literal.value==='*'?{unlimited:'*'}:{integer:BigInt(literal.value??'0').toString()};
    case 'InstanceValue':{
      const target=literal.references.instance?.[0];if(!target)return;
      const definition=catalog.definition(target);return definition.kind==='EnumerationLiteral'?definition.facts?.name:undefined;
    }
  }
}
