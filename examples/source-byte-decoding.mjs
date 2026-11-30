import { createSourceDecoder, parseText } from '@inkstick/core';

const original = Buffer.from('title Colis reçu\nclass Dispatch', 'latin1');
const decode = createSourceDecoder('ISO-8859-1');
const model = parseText(decode(original, 'dispatch.ink'));
process.stdout.write(model.title + '\n');
