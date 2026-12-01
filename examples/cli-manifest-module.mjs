import { diagram } from '@inkstick/core';

export default diagram('class')
  .class('Manifest')
  .class('CargoSeal', 'Cargo seal')
  .connect('Manifest', 'CargoSeal', 'association', { label: 'lists' });
