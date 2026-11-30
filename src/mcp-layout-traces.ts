import { createHash } from 'node:crypto';
import { describeLayoutTrace, type LayoutTrace } from './render/layout-trace.js';

type TraceManifest = ReturnType<typeof describeLayoutTrace> & { baseUri: string };
type TraceResource = { type: 'resource'; resource: { uri: string; mimeType: string; text: string } };

/** Grid and logical pages can reference one measured view. Hash its
 * manifest once in the call and attach each artifact only once. */
export function mcpLayoutTraces() {
  const manifests = new Map<string,TraceManifest>();
  const resources: TraceResource[] = [];
  let bytes = 0;
  return {
    reference(trace: LayoutTrace | undefined): string | undefined {
      if (!trace) return undefined;
      const manifest = describeLayoutTrace(trace);
      const digest = createHash('sha256').update(JSON.stringify(manifest)).digest('hex').slice(0,32);
      const baseUri = `inkstick://trace/${digest}/`;
      if (manifests.has(digest)) return baseUri;
      bytes += manifest.artifacts.reduce((sum,row)=>sum+row.bytes,0);
      if (bytes > 64_000_000) throw new RangeError('MCP layout traces are limited to 64 million UTF-8 bytes. Select fewer documents or disable exportOptions.layoutTrace.');
      manifests.set(digest,{...manifest,baseUri});
      for (const file of trace.artifacts) resources.push({type:'resource',resource:{
        uri:baseUri+file.fileName,mimeType:file.mimeType,text:file.text,
      }});
      return baseUri;
    },
    fields: () => manifests.size ? {layoutTraces:[...manifests.values()]} : {},
    resources,
  };
}
