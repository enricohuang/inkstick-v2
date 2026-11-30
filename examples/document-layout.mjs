import { getRenderingBackend, layoutDocument, layoutGraph, parseText } from '@inkstick/core';

const renderer = process.argv[2] === 'excalidraw' ? 'excalidraw' : 'inkstick';
const diagram = parseText('title Dispatch gates\nclass Gate\nclass Loader\nGate -- Loader');
if (!('nodes' in diagram)) throw new Error('Expected a graph diagram.');
const family = await layoutGraph(diagram, { renderer });
const backend = getRenderingBackend(renderer, diagram.textFormat);
const result = layoutDocument(diagram, family.width, family.height, backend);
console.log(JSON.stringify({ width: result.width, height: result.height, body: result.body, kinds: result.blocks.map(block => block.kind) }, null, 2));
