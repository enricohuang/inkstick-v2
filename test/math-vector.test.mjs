import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileMath, MathError, mathFootprint, mathPackages, maxMathCharacters, maxMathDepth } from '@inkstick/core';

const vector = (syntax, source) => compileMath({ syntax, source });
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const project = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, project));

test('the engine, outline font and original notices match their installed provenance', () => {
  for (const folder of ['mathjax', 'mathjax-tex-font']) {
    const receipt = JSON.parse(read(`third_party/${folder}/provenance.json`));
    const manifest = JSON.parse(read(`node_modules/${receipt.package}/package.json`));
    assert.equal(receipt.version, '4.1.3');
    assert.equal(manifest.version, receipt.version);
    assert.equal(digest(read(`third_party/${folder}/LICENSE`)), receipt.licenseSha256);
    for (const [path, hash] of Object.entries(receipt.fileSha256)) {
      assert.equal(digest(read(`node_modules/${receipt.package}/${path}`)), hash, path);
    }
    if (receipt.fontLicense) assert.equal(digest(read(`third_party/${folder}/OFL.txt`)), receipt.fontLicenseSha256);
    if (receipt.embeddedAsciiMathLicense) {
      assert.equal(digest(read(`third_party/${folder}/ASCIIMath-LICENSE`)), receipt.embeddedAsciiMathLicenseSha256);
    }
  }
});

test('typesets TeX and AsciiMath into immutable measured outlines and MathML', () => {
  const source = String.raw`\frac{a+b}{c}`;
  const reference = { syntax: 'latex', source };
  const tex = compileMath(reference);
  assert.ok(tex.width > 0 && tex.height > tex.baseline && tex.baseline > 0);
  assert.ok(Object.isFrozen(tex));
  assert.equal(compileMath(reference), tex);
  assert.match(tex.svg, /<path /);
  assert.doesNotMatch(tex.svg, /data-mml-node|<use\b|<text\b/);
  assert.match(tex.mathml, /<mfrac\b/);
  assert.match(vector('asciimath', 'sqrt(x^2 + y^2)').mathml, /<msqrt\b/);
  assert.deepEqual(mathFootprint(reference, 11),
    { width: tex.width * 11, height: tex.height * 11, baseline: tex.baseline * 11 });
  assert.deepEqual(mathFootprint({ syntax: 'latex', source: '' }, 16), { width: 0, height: 0, baseline: 0 });
});

test('local macros are isolated and formula limits fail with actionable diagnostics', () => {
  assert.ok(mathPackages.includes('newcommand'));
  assert.match(vector('latex', String.raw`\newcommand{\parcel}{x}\parcel`).mathml, /<mi\b[^>]*>x<\/mi>/);
  assert.throws(() => vector('latex', String.raw`\parcel`), MathError);
  assert.throws(() => vector('latex', String.raw`\require{anything}`), error => error instanceof MathError && error.unsupported);
  assert.throws(() => vector('asciimath', 'x'.repeat(maxMathCharacters + 1)), /4096 characters/);
  assert.throws(() => vector('latex', '{'.repeat(maxMathDepth + 1)), /nesting exceeds 64/);
  assert.throws(() => vector('latex', 'x\u0000y'), /invalid control character/);
  assert.throws(() => mathFootprint({ syntax: 'latex', source: 'x' }, -1), /footprint exceeds/);
});
