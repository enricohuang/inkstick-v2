import { mkdir, writeFile } from 'node:fs/promises';
import { z } from 'zod';
import {
  DiagramSchema, DocumentSetSchema, nativeInterfaceViewOptionsSchema, nativeOperationViewOptionsSchema,
  nativeProfileEditRequestSchema, nativeStructuralTypeOptionsSchema,
  nativeAssociationViewOptionsSchema, associationEndsSchema, naryAssociationEndBindingsSchema,
  nativeMemberViewOptionsSchema, nativeTemplateViewOptionsSchema, nativeMemberValueOptionsSchema,
} from '../dist/index.js';

const directory = new URL('../schema/', import.meta.url);
const schema = z.toJSONSchema(DiagramSchema, { target: 'draft-2020-12', io: 'input' });
schema.$id = 'https://inkstick.local/schema/diagram-v1.json';
schema.title = 'Inkstick diagram v1';
await mkdir(directory, { recursive: true });
await writeFile(new URL('diagram-v1.json', directory), JSON.stringify(schema, null, 2) + '\n');

const documents = z.toJSONSchema(DocumentSetSchema, { target: 'draft-2020-12', io: 'input' });
documents.$id = 'https://inkstick.local/schema/document-set-v1.json';
documents.title = 'Inkstick document set v1';
// Share the published diagram schema while SDK discovery stays self-contained.
documents.$defs.DocumentEntry.properties.diagram = { $ref: 'diagram-v1.json' };
const { DocumentSet, DocumentEntry, SourcePage } = documents.$defs;
documents.$defs = { DocumentSet, DocumentEntry, SourcePage };
await writeFile(new URL('document-set-v1.json', directory), JSON.stringify(documents, null, 2) + '\n');

const profileEdit = z.toJSONSchema(nativeProfileEditRequestSchema, { target: 'draft-2020-12', io: 'input' });
profileEdit.$id = 'https://inkstick.local/schema/profile-edit-v1.json';
profileEdit.title = 'Inkstick native profile edit v1';
await writeFile(new URL('profile-edit-v1.json', directory), JSON.stringify(profileEdit, null, 2) + '\n');

const operationView = z.toJSONSchema(nativeOperationViewOptionsSchema, { target: 'draft-2020-12', io: 'input' });
operationView.$id = 'https://inkstick.local/schema/operation-view-options-v1.json';
operationView.title = 'Inkstick native Operation view options v1';
await writeFile(new URL('operation-view-options-v1.json', directory), JSON.stringify(operationView, null, 2) + '\n');

const interfaceView = z.toJSONSchema(nativeInterfaceViewOptionsSchema, { target: 'draft-2020-12', io: 'input' });
interfaceView.$id = 'https://inkstick.local/schema/interface-view-options-v1.json';
interfaceView.title = 'Inkstick native Interface view options v1';
await writeFile(new URL('interface-view-options-v1.json', directory), JSON.stringify(interfaceView, null, 2) + '\n');

const structuralTypes = z.toJSONSchema(nativeStructuralTypeOptionsSchema, { target: 'draft-2020-12', io: 'input' });
structuralTypes.$id = 'https://inkstick.local/schema/structural-type-options-v1.json';
structuralTypes.title = 'Inkstick native structural type view options v1';
await writeFile(new URL('structural-type-options-v1.json', directory), JSON.stringify(structuralTypes, null, 2) + '\n');

const associationView = z.toJSONSchema(nativeAssociationViewOptionsSchema, { target: 'draft-2020-12', io: 'input' });
associationView.$id = 'https://inkstick.local/schema/association-view-options-v1.json';
associationView.title = 'Inkstick native Association view options v1';
await writeFile(new URL('association-view-options-v1.json', directory), JSON.stringify(associationView, null, 2) + '\n');

const associationEnds = z.toJSONSchema(associationEndsSchema, { target: 'draft-2020-12', io: 'input' });
associationEnds.$id = 'https://inkstick.local/schema/association-end-selectors-v1.json';
associationEnds.title = 'Inkstick native binary Association end selectors v1';
await writeFile(new URL('association-end-selectors-v1.json', directory), JSON.stringify(associationEnds, null, 2) + '\n');

const naryEnds = z.toJSONSchema(naryAssociationEndBindingsSchema, { target: 'draft-2020-12', io: 'input' });
naryEnds.$id = 'https://inkstick.local/schema/nary-association-end-bindings-v1.json';
naryEnds.title = 'Inkstick native n-ary Association end bindings v1';
await writeFile(new URL('nary-association-end-bindings-v1.json', directory), JSON.stringify(naryEnds, null, 2) + '\n');

const memberView = z.toJSONSchema(nativeMemberViewOptionsSchema, { target: 'draft-2020-12', io: 'input' });
memberView.$id = 'https://inkstick.local/schema/member-view-options-v1.json';
memberView.title = 'Inkstick native member view options v1';
await writeFile(new URL('member-view-options-v1.json', directory), JSON.stringify(memberView, null, 2) + '\n');

const templateView = z.toJSONSchema(nativeTemplateViewOptionsSchema, { target: 'draft-2020-12', io: 'input' });
templateView.$id = 'https://inkstick.local/schema/template-view-options-v1.json';
templateView.title = 'Inkstick native Template view options v1';
await writeFile(new URL('template-view-options-v1.json', directory), JSON.stringify(templateView, null, 2) + '\n');

const memberValues = z.toJSONSchema(nativeMemberValueOptionsSchema, { target: 'draft-2020-12', io: 'input' });
memberValues.$id = 'https://inkstick.local/schema/member-value-options-v1.json';
memberValues.title = 'Inkstick native member value options v1';
await writeFile(new URL('member-value-options-v1.json', directory), JSON.stringify(memberValues, null, 2) + '\n');
