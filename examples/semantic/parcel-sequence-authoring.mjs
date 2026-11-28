import { pathToFileURL } from 'node:url';
import {
  buildNativeUmlWorkspace, projectNativeSequenceView, renderNativeSequenceView, serializeUmlWorkspaceJson,
} from '@inkstick/core';

export function parcelSequenceDeclarations() {
  const qualified = alias => 'Intake::' + alias;
  const lifeline = (alias, name) => ({ alias, name });
  const end = (alias, covered) => ({ kind: 'message-occurrence', alias, covered });
  const rootOrder = ['scanSent', 'scanReceived', 'post', 'recorded', 'auditSent', 'fallback'];
  const operandOrder = ['receiptSent', 'receiptReceived'];
  const simpleOccurrence = (alias, parent = 'intake') => ({ alias, element: qualified(alias), parent });
  return {
    umlVersion: '2.5.1', resource: 'urn:example:parcel-sequence-authoring',
    declarations: [
      {
        kind: 'interaction', alias: 'Intake', name: 'Parcel intake',
        lifelines: [lifeline('scanner', 'Barcode scanner'), lifeline('registry', 'Parcel registry')],
        fragments: [
          end('scanSent', 'scanner'), end('scanReceived', 'registry'),
          { kind: 'behavior-execution', alias: 'post', covered: 'registry', start: 'scanReceived',
            finish: qualified('recorded::success::receiptSent') },
          {
            kind: 'combined-fragment', alias: 'recorded', operator: 'opt', covered: ['scanner', 'registry'],
            operands: [{ alias: 'success', covered: ['scanner', 'registry'],
              fragments: [end('receiptSent', 'registry'), end('receiptReceived', 'scanner')],
              guard: { alias: 'logged', specification: { alias: 'condition',
                value: { kind: 'Opaque', body: ['record committed'], languages: ['plain text'] } } },
            }],
          },
          end('auditSent', 'registry'),
          { kind: 'interaction-use', alias: 'fallback', name: 'Handle an unreadable label',
            covered: ['scanner'], refersTo: 'Fallback' },
        ],
        messages: [
          { alias: 'scan', name: 'Register parcel', messageSort: 'synchCall', send: 'scanSent', receive: 'scanReceived' },
          { alias: 'receipt', name: 'Return receipt', messageSort: 'reply',
            send: qualified('recorded::success::receiptSent'), receive: qualified('recorded::success::receiptReceived') },
          { alias: 'audit', name: 'Notify audit', messageSort: 'asynchCall', send: 'auditSent' },
        ],
        orderings: [{ alias: 'submission', before: 'scanSent', after: 'scanReceived' }],
      },
      { kind: 'interaction', alias: 'Fallback', name: 'Manual entry', lifelines: [], fragments: [], messages: [] },
    ],
    views: [{
      kind: 'sequence', id: 'intake', title: 'Parcel receipt',
      interactionView: {
        version: 1, lifelineOrder: ['registry', 'scanner'].map(qualified),
        linearizations: [
          { scope: 'Intake', fragments: rootOrder.map(qualified) },
          { scope: qualified('recorded::success'), fragments: operandOrder.map(alias => qualified('recorded::success::' + alias)) },
        ],
      },
      occurrences: [
        { alias: 'intake', element: 'Intake' },
        ...['scanner', 'registry', ...rootOrder, 'scan', 'audit'].map(alias => simpleOccurrence(alias)),
        { alias: 'success', element: qualified('recorded::success'), parent: 'recorded' },
        ...operandOrder.map(alias => ({ alias, element: qualified('recorded::success::' + alias), parent: 'success' })),
        simpleOccurrence('receipt', 'success'),
      ],
    }],
  };
}

export function parcelSequenceAuthoringView() {
  const { workspace, aliases } = buildNativeUmlWorkspace(parcelSequenceDeclarations());
  return { workspace, interaction: aliases.find(row => row.alias === 'Intake').element };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { workspace, interaction } = parcelSequenceAuthoringView();
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeSequenceView(workspace, 'intake', { interaction, renderer });
    process.stdout.write(image.svg);
  } else {
    const { messages } = projectNativeSequenceView(workspace, 'intake', { interaction });
    console.log(JSON.stringify(messages, null, 2));
  }
}
