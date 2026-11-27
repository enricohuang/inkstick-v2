#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { createDiagramServer } from './mcp.js';

const { values } = parseArgs({ options: { help: { type: 'boolean', short: 'h' } } });
if (values.help) {
  process.stdout.write('inkstick-mcp starts the diagram server over stdio.\n');
} else {
  const server = createDiagramServer();
  await server.connect(new StdioServerTransport());
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => { void server.close().finally(() => process.exit(0)); });
  }
}
