import { pathToFileURL } from 'node:url';
import {
  diagramElementRecord, exportUmlDiagramXmi, importUmlDiagramXmi, uml251DiagramCatalogProfile,
  umlDiagramXmiProfile,
} from '@inkstick/core';
import { auditXmiModel } from './xmi-audit-profile.mjs';
import { auditedIdentity } from './audit-tag-values.mjs';

const auditViewUri = 'urn:example:audited-workflow-diagram';
const owned = 'http://www.omg.org/spec/UML/20161101/UMLDI.xmi#UMLDiagramElement-ownedElement';

export function auditedDiagram() {
  return {
    format: 'inkstick.uml-diagrams', version: 1, profile: uml251DiagramCatalogProfile,
    model: auditXmiModel(),
    resources: [{ uri: auditViewUri, elements: [
      diagramElementRecord('AuditView', 'UMLClassDiagram', {
        isFrame: [false], [owned]: [{ ref: 'CustomerShape' }, { ref: 'DispatchShape' }],
      }),
      diagramElementRecord('CustomerShape', 'UMLShape', { modelElement: [auditedIdentity('Customer')] }),
      diagramElementRecord('DispatchShape', 'UMLShape', { modelElement: [auditedIdentity('Dispatch')] }),
    ] }],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const document = auditedDiagram();
  if (process.argv.includes('--document')) {
    process.stdout.write(JSON.stringify(document, null, 2) + '\n');
  } else {
    const bundle = exportUmlDiagramXmi(document, { profile: umlDiagramXmiProfile, diagramProfiles: true });
    if (process.argv.includes('--bundle')) {
      process.stdout.write(JSON.stringify(bundle, null, 2) + '\n');
    } else {
      const { profile, resources } = bundle;
      const loaded = importUmlDiagramXmi({ profile, resources }, { diagramProfiles: true, expandedProfiles: true });
      for (const instance of loaded.document.model.profileData.instances) {
        console.log(`${instance.id} applies to ${instance.base.ref} with ${instance.baseProperties.length} active role`);
      }
    }
  }
}
