import { getUmlMetamodelCatalog, implementedMetamodelReleases } from '../dist/index.js';

for (const release of implementedMetamodelReleases) getUmlMetamodelCatalog(release);
