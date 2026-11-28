import { parseRichText, richPlainText } from '@inkstick/core';

const caption = '**Parcel** <color:navy>confirmed</color> · Route <U+221E>';
console.log(JSON.stringify(parseRichText(caption).runs, null, 2));
console.log(richPlainText(caption));
