import { compileMath } from '@inkstick/core';
import { mathArtifactNotice } from '../dist/math-license.js';

const syntax = process.argv[2] ?? 'latex';
const source = process.argv[3] ?? String.raw`\frac{a+b}{c}`;
const { svg } = compileMath({ syntax, source });
const notice = mathArtifactNotice.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const metadata = '<metadata data-inkstick-math-license="true">' + notice + '</metadata>';
const drawing = svg.endsWith('/>')
  ? svg.slice(0, -2) + '>' + metadata + '</svg>'
  : svg.replace('>', '>' + metadata);
process.stdout.write(drawing + '\n');
