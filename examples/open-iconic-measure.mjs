import { iconFootprint, iconReference } from '@inkstick/core';

const reference = iconReference('&check{scale=0.75,color=navy}');
if (!reference) throw new Error('The icon reference needs a name and recognized modifiers.');
console.log(JSON.stringify({ reference, metrics: iconFootprint(reference, 18) }, null, 2));
