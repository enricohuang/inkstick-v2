import { getUml22SourceCatalog, getUmlDiagramInterchangeCatalog, getUmlMetamodelCatalog, implementedMetamodelReleases } from '../dist/index.js';

for (const release of implementedMetamodelReleases) getUmlMetamodelCatalog(release);

getUmlDiagramInterchangeCatalog();
getUml22SourceCatalog();
