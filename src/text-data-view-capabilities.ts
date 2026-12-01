import { jsonDataLimits } from './json-data.js';
import { packageStyles } from './model.js';

/** PlantUML Object “Map table or associative array” and Class “Packages
 * style” describe these source views. JSON RFC 8259 §§4–6 define the
 * literal data shapes. An explicit display record preserves authored
 * ordering and number spellings even when the host number type rounds.
 * https://plantuml.com/object-diagram
 * https://plantuml.com/class-diagram
 * https://www.rfc-editor.org/rfc/rfc8259.html */
export const dataViewCapabilities = {
  inlineJson: {
    source: 'Use json Payload {"id":17,"ports":[80,443]} or give a quoted title a stable alias.',
    canonical: 'Object notation json keeps an ordered jsonData tree with authored duplicate keys and number spellings.',
    rendering: 'The renderer measures nested tables, key/value cells, captions and their paint.',
    limits: jsonDataLimits,
    scope: 'Inline JSON is a passive displayed node within a supported UML view. Links and notes address its owner.',
    reference: 'docs/json-data.md', evidence: 'examples/class-json-source.ink',
  },
  objectMaps: {
    field: 'objectNotation', value: 'map', entries: 'mapEntries', endpoints: ['fromEntry', 'toEntry'],
    semantics: 'An Object Map has ordered keys and measured table rows. Supported edges can attach to a displayed row.',
    reference: 'docs/data-and-package-views.md#data-panels-and-map-rows',
  },
  packageStyles: {
    values: packageStyles,
    canonical: 'style.packageStyle selects a Package contour. style.packageFrame controls its visible frame.',
    source: 'Use global skinparam packageStyle, a supported nested style, or a single Package shape label.',
    reference: 'docs/package-stencil-views.md',
  },
  packagePromotions: {
    source: 'Declare a braced Package or Namespace at the same identity as a prior source reference or eligible declaration.',
    canonical: 'Keep the owner ID and first caption. Children use the resulting scope. Prior classifier members or data belong to the earlier view.',
    diagnostics: 'Malformed flat replacements retain their source position. JSON-to-Package promotion carries the native render warning.',
    reference: 'docs/package-stencil-views.md#reopen-an-existing-identity',
  },
  packageBindings: {
    source: 'Earlier classifier clauses and intrinsic Map row links retain their owner identities when a braced Package becomes the final scope.',
    canonical: 'A Package inheritance triangle uses view-connection. A valid generic Realization or Dependency keeps its own relation kind.',
    reference: 'docs/package-stencil-views.md#retain-earlier-connections',
  },
  visibilitySourceReaders: {
    source: 'The active source family interprets hide, remove and unlinked display selectors in its own context.',
    noops: 'Recognized inactive Sequence member controls report a located warning.',
    canonical: 'Graph viewRules and Sequence view retain the resolved display choices without changing their semantic data.',
    reference: 'docs/data-and-package-views.md#visibility-and-ownership', evidence: 'examples/graph-element-source.ink',
  },
} as const;
