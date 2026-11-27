import { getUml22SourceCatalog } from '@inkstick/core';

const catalog = getUml22SourceCatalog();
const source = 'https://www.omg.org/spec/UML/20080501/Infrastructure.xmi';
const classifier = catalog.definition({ source, ref: 'Core-Basic-Class' });
const attributes = catalog.propertyById({ source, ref: 'Core-Basic-Class-ownedAttribute' });

console.log(JSON.stringify({
  profile: catalog.profile,
  declaration: classifier.identity,
  generalizations: catalog.directParents(classifier.identity),
  ownedAttribute: { lower: attributes.lower, upper: attributes.upper, ordered: attributes.ordered },
  sourceLevelRoots: catalog.levels.map(level => ({ level: level.level, root: level.root })),
}, null, 2));
