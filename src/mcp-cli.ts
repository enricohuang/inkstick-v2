#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { graphvizHostOptions } from './graphviz-host-options.js';
import { smetanaHostOptions } from './smetana-host-options.js';
import { createDiagramServer } from './mcp.js';

const args = process.argv.slice(2).map(token => token === '-graphvizdot' || token === '--graphvizdot' ? '--dot-path' : token);
const { values } = parseArgs({ args, options: {
  'dot-path': { type: 'string' }, 'graphviz-timeout': { type: 'string' }, 'strict-graphviz': { type: 'boolean' },
  'smetana-jar': { type: 'string' }, 'java-path': { type: 'string' }, 'smetana-timeout': { type: 'string' },
  help: { type: 'boolean', short: 'h' },
} });
if (values.help) {
  process.stdout.write('inkstick-mcp starts the diagram server over stdio.\n' +
    'Graphviz startup options are --dot-path PATH|vizjs, --strict-graphviz and --graphviz-timeout SECONDS.\n' +
    'Smetana startup options are --smetana-jar PATH, --java-path PROGRAM and --smetana-timeout SECONDS.\n');
} else {
  const smetana = smetanaHostOptions({ jar: values['smetana-jar'] ?? process.env.INKSTICK_SMETANA_JAR,
    javaExecutable: values['java-path'], timeoutSeconds: values['smetana-timeout'] });
  const { graphviz } = graphvizHostOptions(values['dot-path'] ?? process.env.GRAPHVIZ_DOT,
    values['graphviz-timeout'],values['strict-graphviz']);
  const server = createDiagramServer({ smetana, graphviz });
  await server.connect(new StdioServerTransport());
  for (const signal of ['SIGINT', 'SIGTERM'] as const) {
    process.on(signal, () => { void server.close().finally(() => process.exit(0)); });
  }
}
