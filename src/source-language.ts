import { readFileSync } from 'node:fs';
import type { DiagramType } from './model.js';

/** Source dispatch order for the compact document families. */
export const textDiagramTypes = Object.freeze([
  'sequence', 'class', 'object', 'package', 'use-case', 'component', 'deployment', 'state', 'activity', 'flowchart', 'timing',
] as const satisfies readonly DiagramType[]);

// PlantUML's public syntax groups provide the compatibility spellings.
// Lexical names include recognized commands whose effects depend on context.
// https://plantuml.com/command-line
const preprocessorWords = `!assert !define !definelong !dump_memory !else !elseif !enddefinelong !endfor !endfunction
  !endif !endprocedure !endsub !endwhile !final !foreach !function !global !if !ifdef !ifndef !import !include
  !include_many !include_once !includedef !includesub !includeurl !local !log !pragma !procedure !return
  !startsub !theme !undef !unquoted !while`;
const documentWords = `@startuml @enduml allowmixing caption colors endcaption endfooter endheader endlegend footer
  header help hide legend listfonts listopeniconic listsprite listsprites mainframe newpage remove restore scale
  show skin skinparam skinparamlocked stdlib title top uml`;
const structuralWords = `abstract actor agent annotation archimate artifact as card circle class cloud component database
  dataclass datatype diamond entity enum file folder frame hexagon interface json map metaclass namespace node note
  object package port portin portout protocol queue record rectangle state stereotype storage struct together usecase`;
const interactionWords = `activate alt autoactivate autonumber boundary box break collections concise control create
  critical deactivate destroy exception floating group hnote left on opt par participant rdate ref right
  rnote robust set stack binary clock`;
const behaviorWords = `backward case detach else elseif end endif endwhile fork if kill label order repeat return split start stop while`;
const words = [preprocessorWords, documentWords, structuralWords, interactionWords, behaviorWords].join(' ').split(/\s+/);
export const sourceKeywords = Object.freeze([...new Set(words)].sort());

/** PlantUML 1.2026.8 CLI's `-language` skinparameter section contains
 * the property spellings. Effects are decided by the diagram reader.
 * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
const skinParameters = Object.freeze(JSON.parse(readFileSync(
  new URL('../assets/plantuml-skin-parameters.json', import.meta.url), 'utf8',
)) as string[]);

export const sourceLanguage = Object.freeze({
  dialect: 'Inkstick UML/flowchart source',
  keywords: sourceKeywords,
  cssProperties: Object.freeze([
    'FontName', 'FontColor', 'FontSize', 'FontStyle', 'BackGroundColor', 'HyperLinkColor', 'RoundCorner', 'DiagonalCorner',
    'LineColor', 'LineThickness', 'LineStyle', 'Padding', 'Margin', 'MaximumWidth', 'MinimumWidth', 'Shadowing',
    'HyperlinkUnderlineStyle', 'HyperlinkUnderlineThickness', 'HorizontalAlignment',
  ]),
  ignoredHistoricalCssProperties: Object.freeze(['WordWrap', 'ExportedName', 'Image', 'ImagePosition']),
  skinParameters,
  applicability: 'Style effects depend on the diagram family, role and scope. Source diagnostics describe active, ignored and unsupported contexts.',
  reference: 'docs/source-language.md',
});
