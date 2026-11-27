import { pathToFileURL } from 'node:url';
import { mergePackageCharacteristics } from '@inkstick/core';

export const shippingRule = {
  visibility: 'private', lower: '2', upper: '10',
  isDerived: false, isStatic: false, isUnique: true, isReadOnly: true, isOrdered: false, isLeaf: true,
};
export const distributionRule = {
  visibility: 'public', lower: '0', upper: '*',
  isDerived: true, isStatic: false, isUnique: true, isReadOnly: false, isOrdered: true, isLeaf: false,
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const merged = mergePackageCharacteristics('2.5.1', 'property', shippingRule, distributionRule);
  console.log(JSON.stringify(merged, null, 2));
}
