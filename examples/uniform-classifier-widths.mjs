import { diagram,renderSvg } from '@inkstick/core';

const view=diagram('class',{direction:'right',layoutOptions:{uniformClassifierWidth:true}})
  .class('Gate','Gate').interface('Ledger','Warehouse Storage Ledger')
  .object('crate','Parcel instance').realize('Gate','Ledger').build();
process.stdout.write(await renderSvg(view,{renderer:process.argv[2] ?? 'inkstick'}));
