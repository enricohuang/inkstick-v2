import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import examples from './examples.json' with { type: 'json' };

const root = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);
const chapters = process.argv.slice(2);
const selected = examples.filter(({ chapter }) => !chapters.length || chapters.includes(chapter));
assert(selected.length > 0, 'Select at least one chapter from handbook/examples.json.');
for (const chapter of chapters) {
  assert(selected.some(example => example.chapter === chapter), `Unknown example chapter: ${chapter}`);
}

const temporary = await mkdtemp(join(tmpdir(), 'inkstick-handbook-'));
try {
  for (const { chapter, source, figure, renderer, expect } of selected) {
    const input = `examples/${source}`;
    const { stdout } = await cli(['compile', input]);
    const model = JSON.parse(stdout);
    for (const [path, value] of Object.entries(expect)) {
      const actual = path.split('.').reduce((part, field) => part?.[field], model);
      assert.deepEqual(actual, value, `${source}: ${path}`);
    }

    const render = ['render', input, '--renderer', renderer, '--scale', '2', '--no-metadata', '-o'];
    const page = await readFile(join(root, 'handbook', `${chapter}.md`), 'utf8');
    const asset = `docs/previews/${figure}`;
    assert(page.includes(`<<< ../${input}\n`), `${chapter}: import the complete ${input}`);
    assert(page.includes(`${render.join(' ')} output/${figure}\n`), `${chapter}: show the matching render command`);
    assert(page.includes(`../${asset}`), `${chapter}: show the corresponding figure`);

    const generated = join(temporary, figure);
    await cli([...render, generated]);
    const current = await readFile(join(root, asset));
    assert(current.equals(await readFile(generated)), `${asset} differs from the checked-in source. Rerun the chapter's render command.`);
    console.log(`${chapter}: ${source} → ${figure}`);
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
}

function cli(args) {
  return run(process.execPath, ['dist/cli.js', ...args], { cwd: root });
}
