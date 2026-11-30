import { parseTextAsync, renderSvg } from '@inkstick/core';

const source = `title
Dispatch handoff
{{
title Verified <img:status.svg>
class Parcel
}}
end title
class Dispatch`;

const status = '<svg viewBox="0 0 20 20"><path fill="#14824e" d="M1 1h18v18H1z"/><path stroke="white" fill="none" stroke-width="2" d="m4 10 4 4 8-8"/></svg>';
const model = await parseTextAsync(source, {
  async image(request) {
    if (request.source === 'status.svg') return status;
  },
});
process.stdout.write(await renderSvg(model, { metadata: true }));
