import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { createWebLibraryResolver, parseText } from '@inkstick/core';

const fixture = await readFile(new URL('./archive-library/dispatch.zip', import.meta.url));
const server = createServer((request, response) => {
  if (request.url === '/current.zip') response.writeHead(302, { Location: '/releases/dispatch.zip' }).end();
  else if (request.url === '/releases/dispatch.zip') response.end(fixture);
  else response.writeHead(404).end();
});
server.listen(0, '127.0.0.1');
await once(server, 'listening');

try {
  const base = `http://127.0.0.1:${server.address().port}`;
  const lookup = createWebLibraryResolver();
  const library = await lookup({
    target: './current.zip',
    from: `${base}/diagram.ink`,
    location: { line: 1, column: 1 },
  });
  if (!library) throw new Error('The dispatch source library is missing.');
  const model = parseText('!include dispatch/route.ink', { include: library.include });
  console.log(JSON.stringify(model, null, 2));
} finally {
  server.closeAllConnections();
  server.close();
  await once(server, 'close');
}
