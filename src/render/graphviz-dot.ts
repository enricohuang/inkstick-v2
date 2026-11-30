import type { Attributes,Graph } from '@viz-js/viz';

/** Graphviz DOT attributes contain numeric measurements and blank numeric
 * caption tables. Quote generated identifiers independently of drawn labels.
 * https://graphviz.org/doc/info/lang.html */
export function measuredGraphvizDot(graph: Graph): string {
  const attributes = (row: Attributes = {}) => '[' + Object.entries(row).map(([key,value]) => {
    const literal = typeof value === 'object' ? '<'+value.html+'>' : JSON.stringify(String(value));
    return JSON.stringify(key)+'='+literal;
  }).join(', ') + ']';
  return ['digraph {',
    'graph '+attributes(graph.graphAttributes)+';',
    'node '+attributes(graph.nodeAttributes)+';',
    'edge '+attributes(graph.edgeAttributes)+';',
    ...(graph.nodes ?? []).map(node=>JSON.stringify(node.name)+' '+attributes(node.attributes)+';'),
    ...(graph.edges ?? []).map(edge=>JSON.stringify(edge.tail)+' -> '+JSON.stringify(edge.head)+' '+attributes(edge.attributes)+';'),
    '}','',
  ].join('\n');
}
