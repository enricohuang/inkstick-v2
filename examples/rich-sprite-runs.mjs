import { parseRichText, richPlainText } from '@inkstick/core';

const caption = 'Review [[https://example.org/loading{Loading guide} gate <size:26><#teal$marker*0.5></size>]] status';
const { runs } = parseRichText(caption);

console.log(JSON.stringify({ plain: richPlainText(caption), graphic: runs.find(run => run.sprite) }, null, 2));
