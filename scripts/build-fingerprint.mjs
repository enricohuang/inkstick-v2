import { access, readFile, readdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

async function files(root, directory) {
  const paths = [];
  for (const entry of await readdir(resolve(root, directory), { withFileTypes: true })) {
    const path = directory + '/' + entry.name;
    if (entry.isDirectory()) paths.push(...await files(root, path));
    else if (entry.isFile()) paths.push(path);
  }
  return paths;
}

export async function buildFingerprint(root = process.cwd()) {
  const hash = createHash('sha256');
  const inputs = [
    ...await files(root, 'src'),
    ...await files(root, 'assets'),
    ...await files(root, 'third_party'),
    ...await files(root, 'schema'),
    'package.json', 'package-lock.json', 'tsconfig.json', 'scripts/schema.mjs', 'scripts/check-semantic-catalog.mjs',
    'scripts/build-fingerprint.mjs', 'scripts/prune-build.mjs',
  ];
  // Frame each byte sequence by its path and length so changes to file
  // boundaries cannot be mistaken for an unchanged build input.
  for (const path of inputs.sort()) {
    const bytes = await readFile(resolve(root, path));
    hash.update(path + '\0' + bytes.length + '\0');
    hash.update(bytes);
  }
  return { version: 1, digest: hash.digest('hex') };
}

export async function updateFingerprint({ root = process.cwd(), check = false } = {}) {
  const expected = await buildFingerprint(root);
  const stamp = resolve(root, 'dist/render-build.json');
  if (!check) {
    await writeFile(stamp, JSON.stringify(expected) + '\n');
    return expected;
  }

  const entryPoints = [
    'dist/index.js', 'dist/index.d.ts', 'dist/cli.js', 'dist/mcp-cli.js', 'dist/mcp.js',
    'dist/mcp.d.ts', 'schema/diagram-v1.json',
  ];
  try {
    await Promise.all(entryPoints.map(path => access(resolve(root, path))));
  } catch {
    throw new Error('Missing built SDK/CLI/MCP entry point or schema. Run npm run build before packing.');
  }
  let actual;
  try {
    actual = JSON.parse(await readFile(stamp, 'utf8'));
  } catch {
    throw new Error('Missing or invalid build identity. Run npm run build before packing.');
  }
  if (actual.version !== expected.version || actual.digest !== expected.digest) {
    throw new Error('Built output is stale. Run npm run build before packing.');
  }
  return expected;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.some(arg => arg !== '--check')) throw new Error('Use build-fingerprint.mjs [--check].');
    const result = await updateFingerprint({ check: args.includes('--check') });
    if (args.includes('--check')) console.log(`Checked build ${result.digest}`);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
