import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { checkImageFreshness, extractDiagramMetadata, renderPage, renderPng, svgToPng } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const server = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'braille-png-transport', version: '1.0.0' });
const source = 'Clerk -> Desk: check label 2\nDesk --> Clerk: label ready';
const paged = 'Clerk -> Desk: check label 2\nnewpage\nDesk --> Clerk: label ready';
const run = (input, ...options) => spawnSync(process.execPath, [cli, 'render', '-', ...options],
  { input, maxBuffer: 3_000_000 });
const call = (tool, args) => client.callTool({ name: 'inkstick_' + tool, arguments: args });

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [server], stderr: 'pipe' })));
after(() => client.close());

test('local PNG aliases and live MCP match the SDK on whole and selected pages', async () => {
  const options = { pngPresentation: 'braille' };
  const expected = await renderPng(source, options);
  for (const flags of [['--format', 'braille'], ['--format', 'png', '--braille'], ['--braille']]) {
    const reply = run(source, ...flags);
    assert.equal(reply.status, 0, reply.stderr.toString());
    assert.deepEqual(reply.stdout, expected);
  }
  const page = await renderPage(paged, 2, options);
  const selected = svgToPng(page.svg, { scale: 2 });
  const cliPage = run(paged, '--braille', '--page', '2', '--scale', '2');
  assert.equal(cliPage.status, 0, cliPage.stderr.toString());
  assert.deepEqual(cliPage.stdout, selected);
  const mcp = await call('render', { diagram: paged, format: 'png', braille: true, page: 2, scale: 2 });
  assert.equal(mcp.isError ?? false, false);
  assert.equal(mcp.structuredContent.pngPresentation, 'braille');
  assert.equal(mcp.structuredContent.outputs[0].page.logical.number, 2);
  const image = mcp.content.find(row => row.type === 'image');
  assert.equal(image.mimeType, 'image/png');
  assert.deepEqual(Buffer.from(image.data, 'base64'), selected);
});

test('freshness identifies the dot presentation and its fixed renderer across CLI and MCP', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-braille-receipt-'));
  try {
    const target = join(directory, 'receipt.png');
    const options = ['--braille', '--skip-fresh', '-o', target];
    const result = run(source, ...options, '--renderer', 'excalidraw');
    assert.equal(result.status, 0, result.stderr.toString());
    const png = await readFile(target);
    const metadata = extractDiagramMetadata(png);
    assert.equal(metadata.renderer, 'inkstick');
    assert.equal(metadata.renderFingerprint.pngPresentation, 'braille');
    assert.equal(metadata.renderFingerprint.renderer, 'inkstick');
    assert.match(run(source, ...options).stderr.toString(), /Skipped fresh output/);
    assert.equal(checkImageFreshness(png, source, { format: 'png' }).reason, 'render-options-changed');
    const args = { diagram: source, format: 'png', image: png.toString('base64'), renderer: 'excalidraw' };
    const braille = await call('check_freshness', { ...args, braille: true });
    assert.equal(braille.structuredContent.fresh, true);
    const standard = await call('check_freshness', args);
    assert.equal(standard.structuredContent.reason, 'render-options-changed');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('PNG discovery describes the alias and other formats return a located option diagnostic', async () => {
  const catalog = await call('notations', {});
  assert.deepEqual(catalog.structuredContent.exports.png.presentations, ['standard', 'braille']);
  const cliReply = run(source, '--braille', '--format', 'svg', '--json');
  assert.equal(cliReply.status, 1);
  assert.equal(cliReply.stdout.length, 0);
  const diag = JSON.parse(cliReply.stderr.toString()).diagnostics[0];
  assert.deepEqual([diag.code, diag.path], ['export-presentation', 'format']);
  for (const tool of ['render', 'check_freshness']) {
    const result = await call(tool, { diagram: source, format: 'svg', braille: true,
      ...(tool === 'check_freshness' && { image: '<svg/>' }) });
    assert.equal(result.isError, true);
    assert.deepEqual([result.structuredContent.diagnostics[0].code, result.structuredContent.diagnostics[0].path], ['export-presentation', 'format']);
  }
});
