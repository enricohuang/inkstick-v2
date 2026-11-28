import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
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
  const source = `!include ${entry}`;
  const target = resolve(process.argv[2] ?? 'output/web-module.svg');
  await mkdir(dirname(target), { recursive: true });
  if (process.argv[3] === '--cli') {
    const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
    const child = spawn(process.execPath, [cli, 'render', '-', '-o', target, '--overwrite'], {
      stdio: ['pipe', 'inherit', 'inherit'],
    });
    const completed = once(child, 'exit');
    child.stdin.end(source);
    const [status] = await completed;
    if (status !== 0) throw new Error('The local CLI could not render the module.');
  } else {
    const prepared = await compileTextAsync(source, { include: createWebIncludeResolver() });
    if (!prepared.ok) throw new Error(JSON.stringify(prepared.diagnostics));
    await writeFile(target, await renderSvg(prepared.input));
  }
  console.log(target);
} finally {
  const closed = once(server, 'close');
  server.close();
  await closed;
}
