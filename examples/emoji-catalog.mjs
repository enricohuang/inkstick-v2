import { emojiAttribution, emojiCatalog, emojiCode, getEmoji } from '@inkstick/core';

const name = process.argv[2] ?? 'smile';
const code = emojiCode(name);
const icon = getEmoji(name);
if (!code || !icon) throw new RangeError(`Unknown emoji ${name}.`);
const preferredName = emojiCatalog[name.toLowerCase()];
console.log(JSON.stringify({ name, code, preferredName, icon, attribution: emojiAttribution }, null, 2));
