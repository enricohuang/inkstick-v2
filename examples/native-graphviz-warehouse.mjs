import { diagram, renderSvg } from '@inkstick/core';

const [executable = 'dot',renderer = 'inkstick'] = process.argv.slice(2);
const graph = diagram('class',{ direction: 'right' }).layoutEngine('graphviz')
  .class('Receiving').class('Shipping').associate('Receiving','Shipping',{ label:'reserve the loading bay' }).build();
process.stdout.write(await renderSvg(graph,{ graphviz:{executable},renderer }));
