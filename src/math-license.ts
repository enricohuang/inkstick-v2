import { readFileSync } from 'node:fs';

export const mathArtifactNotice = [
  'Mathematical vector glyphs: MathJax TeX font 4.1.3',
  'Copyright (c) 2022, MathJax, Inc. (www.mathjax.org)',
  'SIL Open Font License 1.1',
  'Inkstick scales glyph outlines in generated documents.',
  '',
  readFileSync(new URL('../third_party/mathjax-tex-font/OFL.txt', import.meta.url), 'utf8'),
].join('\n');

export const svgHasMathLicense = (svg: string): boolean => svg.includes('data-inkstick-math-license="true"');
