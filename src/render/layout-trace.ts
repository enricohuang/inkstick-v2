import { AsyncLocalStorage } from 'node:async_hooks';
import { createHash } from 'node:crypto';
import type { DiagramType } from '../model.js';
import type { RendererName } from './backend.js';

export interface LayoutTraceArtifact { fileName: string; mimeType: string; text: string }
export interface LayoutTracePass {
  number: number;
  provider: 'elk' | 'graphviz' | 'smetana';
  input: string;
  output: string;
  dot?: string;
  svg?: string;
  plain?: string;
  stderr?: string;
}

/** Versioned, passive layout observations. The provider's request and
 * response retain their own coordinate frames; final layout uses logical units. */
export interface LayoutTrace {
  version: 1;
  diagramType: DiagramType;
  renderer: RendererName;
  passes: LayoutTracePass[];
  artifacts: LayoutTraceArtifact[];
}

const providerFiles = {
  dot: ['.dot','text/vnd.graphviz'],
  svg: ['.svg','image/svg+xml'],
  plain: ['.plain','text/plain'],
  stderr: ['.stderr.txt','text/plain'],
} as const;
type ProviderFiles = Partial<Record<keyof typeof providerFiles,string>>;

interface TraceSession { next: number; passes: LayoutTracePass[]; artifacts: LayoutTraceArtifact[] }
interface Scene { renderer: RendererName; layout: unknown; svg: string }
const storage = new AsyncLocalStorage<TraceSession | undefined>();
const json = (data: unknown) => JSON.stringify(data,null,2) + '\n';
const jsonFile = (fileName: string, text: string): LayoutTraceArtifact => ({fileName,mimeType:'application/json',text});
const freshSession = (): TraceSession => ({ next: 1, passes: [], artifacts: [] });

export async function collectLayoutTrace<T extends Scene>(enabled: boolean, type: DiagramType, draw: () => Promise<T>) {
  const session = enabled ? freshSession() : undefined;
  // Every scene gets its own scope. A child with tracing disabled stays
  // outside its parent's collection, even inside an overlapping render.
  const result = await storage.run(session, draw);
  return { result, trace: session && completedTrace(session,type,result) };
}

export function beginLayoutPass(provider: LayoutTracePass['provider'], request: unknown) {
  const session = storage.getStore();
  if (!session) return undefined;
  const number = session.next++;
  const stem = `layout-${String(number).padStart(3,'0')}.${provider}`;
  const pass: LayoutTracePass = { number,provider,input:stem+'.input.json',output:stem+'.output.json' };
  // ELK may populate geometry in the passed object. Capture the actual
  // request before that mutation so inputs and outputs can be inspected.
  // https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html
  const input = json(request);
  return (output: unknown, extras: ProviderFiles = {}) => {
    session.passes.push(pass);
    session.artifacts.push(jsonFile(pass.input,input),jsonFile(pass.output,json(output)));
    for (const kind of Object.keys(providerFiles) as (keyof ProviderFiles)[]) {
      const text = extras[kind];
      if (text === undefined) continue;
      const [suffix,mimeType] = providerFiles[kind];
      const fileName = stem+suffix;
      pass[kind] = fileName;
      session.artifacts.push({fileName,mimeType,text});
    }
  };
}

function completedTrace(session: TraceSession, diagramType: DiagramType, result: Scene): LayoutTrace {
  return { version: 1, diagramType, renderer:result.renderer,
    passes: session.passes.sort((a,b)=>a.number-b.number),
    artifacts: [...session.artifacts.sort((a,b)=>a.fileName<b.fileName?-1:a.fileName>b.fileName?1:0),
      jsonFile('layout.json',json(result.layout)),{fileName:'render.svg',mimeType:'image/svg+xml',text:result.svg}],
  };
}

export function combineLayoutTraces(light: LayoutTrace | undefined, dark: LayoutTrace | undefined, result: Scene) {
  const type = light?.diagramType ?? dark?.diagramType;
  if (!type) return undefined;
  const session = freshSession();
  for (const [scheme,trace] of [['light',light],['dark',dark]] as const) {
    if (!trace) continue;
    const prefix = (name: string) => scheme+'/'+name;
    session.passes.push(...trace.passes.map(pass=>({ ...pass,
      number: session.passes.length+pass.number, input: prefix(pass.input), output: prefix(pass.output),
      ...Object.fromEntries((Object.keys(providerFiles) as (keyof ProviderFiles)[]).flatMap(kind=>{
        const name = pass[kind];
        return name ? [[kind,prefix(name)]] : [];
      })),
    })));
    session.artifacts.push(...trace.artifacts.map(artifact=>({ ...artifact,fileName:prefix(artifact.fileName) })));
  }
  return completedTrace(session,type,result);
}

export function describeLayoutTrace(trace: LayoutTrace) {
  const { artifacts,...metadata } = trace;
  return { ...metadata, artifacts: artifacts.map(({fileName,mimeType,text})=>({
    fileName,mimeType,bytes:Buffer.byteLength(text),sha256:createHash('sha256').update(text).digest('hex'),
  })) };
}
