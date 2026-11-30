import { diagram,renderSvg } from '@inkstick/core';

const classView=diagram('class').class('Intake','Intake',{
  style:{minimumWidth:282},templateParameters:['Parcel'],
}).class('Dock').associate('Intake','Dock',{label:'reserve bay'});
const interaction=diagram('sequence').participant('Depot').participant('Gate','Gate',{
  style:{minimumWidth:260},
}).message('Depot','Gate','Request arrival');
const view=process.argv[2]==='sequence'?interaction:classView;
process.stdout.write(await renderSvg(view,{renderer:process.argv[3]??'inkstick'}));
