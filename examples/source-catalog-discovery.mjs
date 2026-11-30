import { createMemorySourceCatalog, parseText } from '@inkstick/core';

const catalog = createMemorySourceCatalog({ themes: { Harbor: 'skinparam BackgroundColor white' }, standardLibraries: {
  dispatch: { version: '1.3', source: 'Shipping review', modules: { 'record.puml': 'class Receipt' } },
} });
const source = `!$libraries = %get_all_stdlib()
!$details = %get_all_stdlib(detailed)
title Library: $libraries[0] $details.dispatch.version
!include <dispatch/record>`;
process.stdout.write(parseText(source, { catalog }).title + '\n');
