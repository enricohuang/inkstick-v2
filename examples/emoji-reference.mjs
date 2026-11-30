import { emojiFootprint, emojiReference } from '@inkstick/core';

const inputs = [':smile:', '#0:smile:', '#teal:smile:'];
console.log(JSON.stringify({
  references: inputs.map(body => emojiReference(body)),
  viewport: emojiFootprint(18),
}, null, 2));
