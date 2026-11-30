#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { smetanaHostOptions } from './smetana-host-options.js';
import { createDiagramServer } from './mcp.js';

const { values } = parseArgs({ options: {
  'smetana-jar': { type: 'string' }, 'java-path': { type: 'string' }, 'smetana-timeout': { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  process.stdout.write('inkstick-mcp starts the diagram server over stdio.\n' +
    'Smetana startup options are --smetana-jar PATH, --java-path PROGRAM and --smetana-timeout SECONDS.\n');
} else {
  const smetana = smetanaHostOptions({ jar: values['smetana-jar'] ?? process.env.INKSTICK_SMETANA_JAR,
    javaExecutable: values['java-path'], timeoutSeconds: values['smetana-timeout'] });
  const server = createDiagramServer({ smetana });
  await server.connect(new StdioServerTransport());
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => { void server.close().finally(() => process.exit(0)); });
  }
}
