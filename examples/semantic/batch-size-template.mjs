import { readFile } from 'node:fs/promises';
import { NativeTemplateIndex, NativeValueSpecificationIndex, nativePrimitiveTypesLibrary, parseUmlModelJson } from '@inkstick/core';

const data = JSON.parse(await readFile(new URL('./batch-size-template.model.json', import.meta.url), 'utf8'));
const library = nativePrimitiveTypesLibrary(data.umlVersion);
const model = parseUmlModelJson({ ...data, resources: [...data.resources, library.resource] });
const templates = new NativeTemplateIndex(model);
templates.assertTemplates();
const binding = templates.binding({ ref: 'ArchiveBinding', resource: data.resources[0].uri });
const parameter = binding.parameters[0];
const size = new NativeValueSpecificationIndex(model).integerValue(parameter.actual);
console.log(`The ${parameter.origin} for ${parameter.formal.ref} is ${size}`);
