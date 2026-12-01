import { performance } from 'node:perf_hooks';
import { escapeXml } from './render/text.js';

type AttemptPhase = 'preflight' | 'execute';
const formats = ['text', 'json', 'html', 'xml'] as const;
type ReportFormat = typeof formats[number];
interface RunOptions {
  enable?: boolean;
  disable?: boolean;
  format?: string;
  output?: string;
  duration?: boolean;
  progress?: boolean;
  realtime?: boolean;
  loop?: boolean;
}
interface InputAttempt { file: string; phase: AttemptPhase; ok: boolean; durationMs: number }
interface RunSnapshot {
  schemaVersion: 1;
  product: 'Inkstick';
  selected: number;
  completed: number;
  succeeded: number;
  failed: number;
  elapsedMs: number;
  inputs: InputAttempt[];
}

const milliseconds = (time: number) => Math.round(time * 1000) / 1000;

function formatReport(format: ReportFormat, run: RunSnapshot): string {
  const { selected, completed, succeeded, failed, elapsedMs, inputs } = run;
  if (format === 'json') return JSON.stringify(run, null, 2) + '\n';
  if (format === 'xml') {
    const rows = inputs.map(item =>
      `<input file="${escapeXml(item.file)}" phase="${item.phase}" ok="${item.ok}" durationMs="${item.durationMs}"/>`);
    return '<?xml version="1.0" encoding="UTF-8"?>' +
      `<statistics product="Inkstick" selected="${selected}" completed="${completed}" succeeded="${succeeded}" failed="${failed}" elapsedMs="${elapsedMs}">` +
      rows.join('') + '</statistics>\n';
  }
  if (format === 'html') {
    const rows = inputs.map(item =>
      `<tr><td>${escapeXml(item.file)}</td><td>${item.phase}</td><td>${item.ok ? 'ok' : 'error'}</td><td>${item.durationMs}</td></tr>`);
    return '<!doctype html><html lang="en"><meta charset="utf-8"><title>Inkstick statistics</title><h1>Inkstick statistics</h1>' +
      `<p>Selected ${selected}, completed ${completed}, succeeded ${succeeded}, failed ${failed}, elapsed ${elapsedMs} ms.</p>` +
      '<table><thead><tr><th>Input</th><th>Phase</th><th>Status</th><th>Milliseconds</th></tr></thead><tbody>' +
      rows.join('') + '</tbody></table></html>\n';
  }
  const rows = inputs.map(item => `${item.file}: ${item.ok ? 'ok' : 'error'} (${item.phase}, ${item.durationMs} ms)`);
  return ['Inkstick statistics', `Selected: ${selected}`, `Completed: ${completed}`, `Succeeded: ${succeeded}`,
    `Failed: ${failed}`, `Elapsed: ${elapsedMs} ms`, ...rows].join('\n') + '\n';
}

/** PlantUML Command line, “Statistics”. Observe the jobs this process
 * actually attempted. A completed rendering attempt replaces the
 * same input's check, which keeps final progress in selected order.
 * https://plantuml.com/command-line */
export class CliRunStatistics {
  private readonly began = performance.now();
  private readonly attempts = new Map<string, InputAttempt>();
  private readonly report: boolean;
  private readonly format: ReportFormat;
  private readonly timer?: ReturnType<typeof setInterval>;

  constructor(private readonly inputs: readonly string[], private readonly options: RunOptions,
    private readonly emit: (text: string) => void) {
    this.report = Boolean(options.enable || options.format !== undefined || options.output !== undefined || options.realtime || options.loop);
    this.format = (options.format ?? 'text') as ReportFormat;
    if (!formats.includes(this.format)) throw new Error('--stats-format must be text,json,html or xml.');
    if (options.disable && this.report) throw new Error('Choose --disable-stats or enabled statistics/report options.');
    if (options.loop) {
      this.live();
      this.timer = setInterval(() => this.live(), 250);
      this.timer.unref();
    }
  }

  private snapshot(): RunSnapshot {
    const inputs = this.inputs.flatMap(file => {
      const attempt = this.attempts.get(file);
      return attempt ? [attempt] : [];
    });
    const failed = inputs.filter(item => !item.ok).length;
    return {
      schemaVersion: 1, product: 'Inkstick', selected: this.inputs.length, completed: inputs.length,
      succeeded: inputs.length - failed, failed, elapsedMs: milliseconds(performance.now() - this.began), inputs,
    };
  }

  private live() {
    this.emit(JSON.stringify({ statistics: true, ...this.snapshot() }) + '\n');
  }

  async track<Result>(file: string, phase: AttemptPhase, attempt: () => Promise<Result>,
    succeeds: (result: Result) => boolean = () => true): Promise<Result> {
    if (!this.report && !this.options.progress) return attempt();
    const started = performance.now();
    let ok = false;
    try {
      const result = await attempt();
      ok = succeeds(result);
      return result;
    } finally {
      this.attempts.set(file, { file, phase, ok, durationMs: milliseconds(performance.now() - started) });
      if (this.options.progress) {
        const completed = this.attempts.size;
        const filled = Math.round(20 * completed / this.inputs.length);
        this.emit(`[${'#'.repeat(filled)}${'.'.repeat(20 - filled)}] ${completed}/${this.inputs.length} ${phase} ${file}: ${ok ? 'ok' : 'error'}\n`);
      }
      if (this.options.realtime) this.live();
    }
  }

  async finish(write: (text: string, output: string) => Promise<void>): Promise<void> {
    if (this.timer) clearInterval(this.timer);
    if (!this.report && !this.options.duration) return;
    const run = this.snapshot();
    if (this.options.duration) this.emit(`Duration: ${run.elapsedMs} ms\n`);
    if (!this.report) return;
    const text = formatReport(this.format, run);
    if (this.options.output !== undefined) await write(text, this.options.output);
    else this.emit(text);
  }
}
