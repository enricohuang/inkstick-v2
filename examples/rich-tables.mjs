import { parseRichDocument } from '@inkstick/core';

const caption = [
  '<#aliceblue,#navy>|=Parcel|=State|',
  '|P-17|<r>Loaded|',
  '|P-18|<r>Waiting|',
  '|_ Dock',
  '  |_ East bay',
  '  |_ West bay',
].join('\n');
console.log(JSON.stringify(parseRichDocument(caption), null, 2));
