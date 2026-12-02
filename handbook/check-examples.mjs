import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import examples from './examples.json' with { type: 'json' };
import exercises from './exercises.json' with { type: 'json' };

const root = fileURLToPath(new URL('../', import.meta.url));
const run = promisify(execFile);
const chapters = process.argv.slice(2);
const inScope = ({ chapter }) => !chapters.length || chapters.includes(chapter);
for (const chapter of chapters) {
  assert([...examples, ...exercises].some(example => example.chapter === chapter), `Unknown example chapter: ${chapter}`);
}

const temporary = await mkdtemp(join(tmpdir(), 'inkstick-handbook-'));
try {
  for (const { chapter, page = `${chapter}.md`, source, figure, renderer, expect } of examples.filter(inScope)) {
    const input = `examples/${source}`;
    await checkModel(input, expect);

    const render = ['render', input, '--renderer', renderer, '--scale', '2', '--no-metadata', '-o'];
    const pagePath = join(root, 'handbook', page);
    const markdown = await readFile(pagePath, 'utf8');
    const asset = `docs/previews/${figure}`;
    assert(markdown.includes(`<<< ${pathFromPage(pagePath, input)}\n`), `${page}: import the complete ${input}`);
    assert(markdown.includes(`${render.join(' ')} output/${figure}\n`), `${page}: show the matching render command`);
    assert(markdown.includes(pathFromPage(pagePath, asset)), `${page}: show the corresponding figure`);

    const generated = join(temporary, figure);
    await cli([...render, generated]);
    const current = await readFile(join(root, asset));
    assert(current.equals(await readFile(generated)), `${asset} differs from the checked-in source. Rerun the chapter's render command.`);
    console.log(`${chapter}: ${source} → ${figure}`);
  }

  for (const { chapter, page = `${chapter}.md`, source, practice, before, after, expect } of exercises.filter(inScope)) {
    const markdown = await readFile(join(root, 'handbook', page), 'utf8');
    const figure = practice.replace(/\.(ink|json)$/, '.svg');
    assert(markdown.includes(`cp examples/${source} output/${practice}`), `${page}: show what to copy`);
    assert(markdown.includes(before) && markdown.includes(after), `${page}: show both sides of the edit`);
    assert(markdown.includes(`render output/${practice} -o output/${figure}`), `${page}: show how to render the edit`);

    // Apply the documented change to a scratch copy, as the reader does.
    const original = await readFile(join(root, 'examples', source), 'utf8');
    const pieces = original.split(before);
    assert.equal(pieces.length, 2, `${source}: exercise must select exactly one occurrence`);
    const edited = join(temporary, practice);
    await writeFile(edited, pieces.join(after));
    await checkModel(edited, expect);
    const output = join(temporary, figure);
    await cli(['render', edited, '-o', output]);
    assert.match(await readFile(output, 'utf8'), /<svg\b/, `${practice}: rendered edit`);
    console.log(`${chapter}: exercise ${practice}`);
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
}

async function checkModel(input, expect) {
  const { stdout } = await cli(['compile', input]);
  const model = JSON.parse(stdout);
  for (const [path, value] of Object.entries(expect)) {
    const actual = path.split('.').reduce((part, field) => part?.[field], model);
    assert.deepEqual(actual, value, `${input}: ${path}`);
  }
}

function pathFromPage(page, input) {
  return relative(dirname(page), join(root, input)).split(sep).join('/');
}

function cli(args) {
  return run(process.execPath, ['dist/cli.js', ...args], { cwd: root });
}
