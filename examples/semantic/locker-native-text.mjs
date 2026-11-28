import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { compileNativeUmlText, renderNativeClassView, serializeUmlWorkspaceJson } from '@inkstick/core';

export const lockerClassSource = readFileSync(new URL('locker-native-class.puml', import.meta.url), 'utf8');
export const lockerClassTextOptions = {
  umlVersion: '2.5.1', kind: 'class', resource: 'urn:example:locker-native-text',
  primitiveTypes: true, viewId: 'lockers', sourceName: 'locker-native-class.puml',
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = compileNativeUmlText(lockerClassSource, lockerClassTextOptions);
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(result.workspace));
  } else if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeClassView(result.workspace, 'lockers', {
      renderer, showAssociations: true, showInterfaces: true, showOperations: true, showMemberValues: true,
    });
    process.stdout.write(image.svg);
  } else {
    console.log(JSON.stringify(result.aliases.map(row => ({ alias: row.alias, metaclass: row.metaclass })), null, 2));
  }
}
