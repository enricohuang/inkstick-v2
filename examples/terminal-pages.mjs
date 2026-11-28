import { iterateTextPages } from '@inkstick/core';

const source = `
title Loading %page% of %lastpage%
footer Dispatch copy %page%
Loader -> Dispatch: Stage pallet
newpage Handoff %page% of %lastpage%
Dispatch --> Loader: Bay assigned
`;

for await (const page of iterateTextPages(source)) process.stdout.write(page.text);
