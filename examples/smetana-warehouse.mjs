import { diagram, renderSvg } from '@inkstick/core';

const [jar, renderer = 'inkstick'] = process.argv.slice(2);
if (!jar) throw new Error('Supply the path to a local PlantUML MIT runtime JAR.');
const graph = diagram('class', { direction: 'right' }).layoutEngine('smetana')
  .node('package','Receiving').within('Receiving', scope => scope.class('Dock'))
  .class('Bay').associate('Dock','Bay',{ label: 'release a manifest' }).build();
process.stdout.write(await renderSvg(graph,{ smetana: { jar },renderer }));
