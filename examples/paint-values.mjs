import { colorHex, parseBackgroundPaint, parseTextColor, resolveTextColor } from '@inkstick/core';

const background = parseBackgroundPaint('aliceblue|#315a85', false, { allowStopHash: true });
const heading = parseTextColor('#?navy:white');
if (!background || !heading) throw new Error('The receipt colors need valid literals.');

console.log(JSON.stringify({
  background,
  heading,
  headingOnBackground: resolveTextColor(heading, background),
  receiptHighlight: colorHex('#e8c'),
}, null, 2));
