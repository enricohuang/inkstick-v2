import { getUmlMetamodelCatalog } from '@inkstick/core';

const catalog = getUmlMetamodelCatalog('2.5.1');
const attribute = catalog.property('Class', 'ownedAttribute');
console.log(JSON.stringify({
  version: catalog.version,
  classIsElement: catalog.isSubtypeOf('Class', 'Element'),
  ownedAttribute: {
    id: attribute.definition.id,
    type: attribute.typeReference,
    lower: attribute.lower,
    upper: attribute.upper,
    composite: attribute.composite,
    opposites: attribute.opposites,
  },
}, null, 2));
