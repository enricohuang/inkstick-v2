import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyNativeUmlProfile, applyNativeUmlStereotype, createNativeUmlProfile, exportNativeXmi,
  importNativeXmi, native25XmiProfile, nativeProfileLibraries, nativeXmiProfile, NativeProfileTagIndex,
  parseUmlModelJson, SemanticDataError, SemanticReferenceIndex,
} from '@inkstick/core';
import { auditIdentity, expandedAuditModel } from '../examples/semantic/expanded-audit-profile.mjs';
import { auditedIdentity, taggedAuditModel } from '../examples/semantic/audit-tag-values.mjs';
import { auditXmiModel } from '../examples/semantic/xmi-audit-profile.mjs';

const encode = (model, options = {}) => exportNativeXmi(model, { profile: nativeXmiProfile, ...options });
const primary = ({ profile, resources }) => ({ profile, resources: structuredClone(resources) });
const read = (bundle, options = {}) => importNativeXmi(primary(bundle), { expandedProfiles: true, ...options });
const nameOf = (model, identity) => new SemanticReferenceIndex(model).resolve(identity).element.properties.name[0];
const failsWith = (code, located = false) => error => {
  assert(error instanceof SemanticDataError);
  const issue = error.diagnostics.find(diagnostic => diagnostic.code === code);
  assert(issue, JSON.stringify(error.diagnostics));
  if (located) {
    assert.equal(issue.source?.name, 'audited.xmi');
    assert(issue.source.line > 1 && issue.source.column > 0);
  }
  return true;
};

function flatProfileModel() {
  const uri = 'urn:example:library-records';
  const libraries = nativeProfileLibraries();
  const definition = createNativeUmlProfile({
    uri: 'urn:example:review-profile', id: 'Review', name: 'Review', namespace: 'urn:example:review',
    stereotypes: [{ id: 'Reviewed', name: 'Reviewed', extends: 'Class' }],
  });
  const profile = { resource: definition.uri, ref: 'Review' };
  const withProfile = applyNativeUmlProfile({
    format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
    resources: [definition, ...libraries.resources, { uri, elements: [
      { id: 'Records', metaclass: 'Package', properties: { packagedElement: [{ ref: 'Book' }] } },
      { id: 'Book', metaclass: 'Class', properties: {} },
    ] }],
  }, { id: 'ReviewApplications', package: { resource: uri, ref: 'Records' }, profile });
  return applyNativeUmlStereotype(withProfile, {
    id: 'BookReview', resource: uri, profile, stereotype: { resource: definition.uri, ref: 'Reviewed' },
    base: { resource: uri, ref: 'Book' },
  });
}

test('flat Profile applications use a namespace object and retain version one carriers', () => {
  const model = flatProfileModel();
  const bundle = encode(model);
  assert(bundle.capabilities.appliedProfiles);
  assert.match(bundle.resources.at(-1).xml, /<p0:Reviewed xmi:id="BookReview">\s*<base_Class xmi:idref="Book"\/>/);
  assert.deepEqual(importNativeXmi(bundle).model, model);
  const raw = importNativeXmi(primary(bundle)).model.profileData;
  assert.equal(raw.version, 1);
  assert.equal(raw.instances[0].base.ref, 'Book');
});

test('source-bound XMI restores expanded carriers, canonical IDs, and exact collections', () => {
  const model = auditXmiModel();
  const bundle = encode(model);
  assert.equal(bundle.preservation.profileCarrierVersion, 2);
  assert.deepEqual(importNativeXmi(bundle).model, parseUmlModelJson(model));
  assert.throws(() => importNativeXmi(bundle, { expandedProfiles: false }), failsWith('expanded-profile-import-disabled'));
});

test('primary XML preserves both role selections and the exact inherited integer tag', () => {
  const { model, origins } = read(encode(auditXmiModel()));
  const dispatch = model.profileData.instances.find(({ id }) => id === 'DispatchLog');
  const customer = model.profileData.instances.find(({ id }) => id === 'CustomerLog');
  assert.equal(dispatch.base.ref, 'Dispatch');
  assert.equal(customer.base.ref, 'Customer');
  assert.deepEqual(dispatch.baseProperties.map(identity => nameOf(model, identity)), ['base_StateMachine']);
  assert.deepEqual(customer.baseProperties.map(identity => nameOf(model, identity)), ['base_Class']);
  assert.deepEqual(customer.values[0].values, [{ integer: '9007199254740993' }]);
  const [count] = new NativeProfileTagIndex(model).values(auditedIdentity(dispatch.id), customer.values[0].property);
  assert.deepEqual(count.effective, [{ integer: '0' }]);
  assert(origins.some(({ elementId, path }) => elementId === dispatch.id && path.endsWith('/baseProperties/0')));
});

test('the base field selects the role even when the same target conforms to both candidates', () => {
  const model = taggedAuditModel();
  model.profileData.instances[0].baseProperties = [auditIdentity('@profile/Audit/Logged/base')];
  const { model: decoded } = read(encode(model));
  const [instance] = decoded.profileData.instances;
  assert.equal(instance.base.ref, 'Dispatch');
  assert.deepEqual(instance.baseProperties.map(identity => nameOf(decoded, identity)), ['base_Class']);
});

test('two active base fields in primary XML report the second field location', () => {
  const input = primary(encode(auditXmiModel()));
  const document = input.resources.at(-1);
  document.sourceName = 'audited.xmi';
  document.xml = document.xml.replace(
    '<base_StateMachine xmi:idref="Dispatch"/>',
    '<base_StateMachine xmi:idref="Dispatch"/>\n    <base_Class xmi:idref="Dispatch"/>',
  );
  assert.throws(() => importNativeXmi(input, { expandedProfiles: true }), failsWith('profile-xmi-base', true));
});

test('required completion checks the selected role during export and primary import', () => {
  const definition = expandedAuditModel();
  definition.resources[0].elements.find(({ id }) => id === 'MachineEnd').properties.lowerValue = [{ ref: 'RequiredMachine' }];
  definition.resources[0].elements.push({
    id: 'RequiredMachine', metaclass: 'LiteralInteger', properties: { value: [{ integer: '1' }] },
  });
  const model = taggedAuditModel([], definition);
  const bundle = encode(model, { completeApplications: true });
  assert.equal(read(bundle, { completeApplications: true }).model.profileData.instances[0].base.ref, 'Dispatch');
  model.profileData.instances[0].baseProperties = [auditIdentity('@profile/Audit/Logged/base')];
  const incomplete = encode(model);
  const required = failsWith('required-stereotype-application-missing');
  assert.throws(() => encode(model, { completeApplications: true }), required);
  assert.throws(() => read(incomplete, { completeApplications: true }), required);
});

test('expanded mapping work limits cover export and primary import', () => {
  const model = auditXmiModel();
  const bundle = encode(model);
  const earlyAdmission = failsWith('profile-work-budget-exhausted');
  assert.throws(() => encode(model, { maxProfileSteps: 1 }), earlyAdmission);
  assert.throws(() => read(bundle, { maxProfileSteps: 1 }), earlyAdmission);
  assert.throws(() => read(bundle, { maxProfileSteps: 1200 }), failsWith('profile-xmi-work-budget'));
});

test('UML 2.5 advertises the core mapping and refuses applied Profiles', () => {
  const model = flatProfileModel();
  const coreModel = { ...model, umlVersion: '2.5', profileData: undefined, resources: [] };
  assert.equal(encode(coreModel, { profile: native25XmiProfile }).capabilities.appliedProfiles, false);
  assert.throws(
    () => encode({ ...model, umlVersion: '2.5' }, { profile: native25XmiProfile }),
    failsWith('profile-native-version'),
  );
});
