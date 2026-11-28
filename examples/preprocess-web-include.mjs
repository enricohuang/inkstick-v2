import { mkdir, writeFile } from 'node:fs/promises';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { compileTextAsync, createWebIncludeResolver, renderSvg } from '@inkstick/core';

const modules = new Map([
  ['/published/modules/dispatch.ink', '!include labels.ink\nclass Desk\nDesk --> Locker : sends parcel'],
  ['/published/modules/labels.ink', 'class "Pickup locker" as Locker'],
]);
const server = createServer((request, response) => {
  if (request.url === '/current.ink') {
    response.writeHead(302, { Location: '/published/modules/dispatch.ink' }).end();
    return;
  }
  const body = modules.get(request.url);
  response.writeHead(body === undefined ? 404 : 200, { 'Content-Type': 'text/plain; charset=utf-8' }).end(body);
});

server.listen(0, '127.0.0.1');
await once(server, 'listening');
try {
  const entry = `http://127.0.0.1:${server.address().port}/current.ink`;
  const prepared = await compileTextAsync(`!include ${entry}`, { include: createWebIncludeResolver() });
  if (!prepared.ok) throw new Error(JSON.stringify(prepared.diagnostics));
  const target = resolve(process.argv[2] ?? 'output/web-module.svg');
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, await renderSvg(prepared.input));
  console.log(target);
} finally {
  const closed = once(server, 'close');
  server.close();
  await closed;
}
