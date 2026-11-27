import { pathToFileURL } from 'node:url';
import { NativePackageMergeIndex } from '@inkstick/core';
import { parcelMergeModel, parcelRef } from './parcel-package-merge.mjs';

export function parcelExpansionModel() {
  const model = parcelMergeModel();
  const elements = model.resources[0].elements;
  const byId = id => elements.find(item => item.id === id);
  byId('Dispatch').properties.packagedElement.push({ ref: 'Measurement' });
  byId('publicCapacity').properties.type = [{ ref: 'Measurement' }];
  byId('internalCapacity').properties.type = [{ ref: 'Measurement' }];
  elements.push({ id: 'Measurement', metaclass: 'DataType', properties: { name: ['Measurement'] } });
  return model;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = parcelExpansionModel();
  const index = new NativePackageMergeIndex(model);
  if (process.argv.includes('--model')) {
    console.log(JSON.stringify(model, null, 2));
  } else {
    const result = process.argv.includes('--normalize')
      ? index.normalize(parcelRef('Dispatch'))
      : index.expand(parcelRef('Dispatch'));
    console.log(JSON.stringify(result, null, 2));
  }
}
