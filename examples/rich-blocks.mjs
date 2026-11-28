import { parseRichDocument, richDocumentPlainText } from '@inkstick/core';

const caption = '= Pickup audit\n# Receive the order\n## Read item codes\n# Confirm the bay\n--Receipt--\n<code>\n  bag = lookup(order)\n</code>';
console.log(JSON.stringify(parseRichDocument(caption), null, 2));
console.log(richDocumentPlainText(caption));
