import { conditionViewSkin, isConditionViewParameter, resolveWorkflowConditionViews,
  type ConditionViewSetting, type WorkflowConditionViews } from './text-condition-views.js';
import { flatMinimumWidth, readMinimumWidth, sourceMinimumWidthTargets } from './text-minimum-width.js';
import { flatUniformWidth, TextUniformWidth } from './text-uniform-width.js';
import { TextLayoutTrace } from './text-layout-trace.js';
import { isGraphAspectPragma, TextGraphAspect } from './text-graph-aspect.js';
import { TextEdgeRouting } from './text-edge-routing.js';
import { TextInheritanceGrouping } from './text-inheritance-grouping.js';
import { TextLayoutEngine } from './text-layout-engine.js';
import { flatSpacing, isGraphSpacing, TextGraphSpacing } from './text-graph-spacing.js';
import { backgroundValue } from './text-colors.js';
import { colorHex } from './colors.js';
import { PaintError, parseBackgroundPaint } from './paint.js';
import { maxStyleRules } from './style-limits.js';
import { matchingStyleRules, styleSpecificity } from './style-matching.js';
import { orderedDiagramRules } from './render/page-style.js';
import { matchingGraphTextRules } from './render/graph-text-rules.js';
import { TextGraphHeadPaint, type GraphHeadPaintScope } from './text-graph-head-paint.js';
import { graphTypes } from './diagram-families.js';
import { boxedClassifierKinds } from './registry.js';
import { nodeNotation } from './classifier-symbols.js';
import { descriptionShapeOf, descriptionShapes } from './description-shapes.js';
import { suppressedPackageStencil, type SuppressedPackageStencil } from './text-package-shape-label.js';
import { nodeStereotypes } from './stereotypes.js';
import { annotationFramePaint, annotationRole, annotationRoles, numericStrokePattern, type AnnotationRole } from './text-annotation-paint.js';
import { annotationFontColor } from './text-foreground-paint.js';
import { annotationAlignment, annotationFontSize, annotationFontStyle, annotationWidth } from './text-annotation-typography.js';
import { isPageBorderBlock, isPageBorderDirective, TextPageBorder, type TextPageBorderSettings } from './text-page-border.js';
import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import { workflowBoundaryScope } from './workflow-swimlanes.js';
import { hasHyperlinkScheme, supportedHyperlinkTarget, type Hyperlink } from './hyperlinks.js';
import { BoxSpacingSchema, HyperlinkUnderlineSchema, SvgLinkTargetSchema, VisibilityIconsSchema, VisibilitySchema, actorStyles, packageStyles, participantKinds, timingModes, type PackageStyle, type BackgroundPaint, type BoxSpacing, type ColorMode, type Diagram, type DiagramEdge, type DiagramNode, type DiagramType, type ExportOptions, type FrameStyle, type GraphDiagram, type GraphLayoutOptions, type HyperlinkOptions, type PageStyle, type Participant, type SequenceEventInput, type Style, type StyleRule, type StyleSelector, type SvgExportOptions, type TextStyle, type VisibilityIcons } from './model.js';
import type { DiagramInput } from './model.js';
import { reorderIndexedLocations, type SourceMap } from './text-source.js';
import { sourceNoticeBlocks } from './text-source-notices.js';
import { readSvgWidthPragma, svgSizePragma } from './text-width-pragma.js';
import { FontNameSchema } from './fonts.js';
import { graphClassSizeRules, graphCssTextRules, graphCssFontScope, graphDefaultTextRules, graphSkinFontRules, isGraphFontProperty, isIgnoredArrowFont, legacyGraphFontKey } from './text-graph-fonts.js';

const baseThemeDirective = /^theme(?:\s+(.*))?$/d;
const styleOpen = /^<style>/i;
const styleClose = /^<\/style>/i;
const mediaStart = /^@media\b/i;
const darkMedia = /^@media\s*\(\s*prefers-color-scheme\s*:\s*dark\s*\)$/i;
const elementColorProperties = new Set(['backgroundcolor', 'linecolor', 'fontcolor']);
const darkColorProperties = new Set([...elementColorProperties, 'headcolor', 'hyperlinkcolor']);
const darkMediaHint = 'Use @media (prefers-color-scheme:dark) for dark color overrides.';
const styleProperty = /^([a-z][a-z0-9-]*)(?:\s*:\s*|\s+)(.+)$/id;
const customStyleProperty = /^(--[a-z0-9_-]+)(?:\s*:\s*|\s+)(.+)$/i;
const styleVariable = /^var\((--[A-Za-z0-9_-]+)\)$/;
const diagramScopes: Record<string, readonly DiagramType[]> = {
  classdiagram: ['class', 'package', 'profile', 'composite-structure'],
  objectdiagram: ['object'],
  componentdiagram: ['component', 'deployment'],
  sequencediagram: ['sequence'],
  activitydiagram: ['activity', 'flowchart', 'interaction-overview'],
  statediagram: ['state'],
  timingdiagram: ['timing'],
};
const legacyTextSpacingKey = /^(?:(?:participant)?margin|(?:participant|activity|class|object|note)?padding)$/;
const declaration = /^skinparam(?:locked)?\s+(backgroundcolor|circlebackgroundcolor|(?:participant)?margin|(?:participant|activity|class|object|note|(?:sequence)?box)?padding|box(?:font(?:color|name|size|style)|bordercolor|backgroundcolor)|defaultfontname|[a-z]*defaultmonospacedfontname|[a-z]*handwritten|guillemet|[a-z]*monochrome|[a-z]*genericdisplay|[a-z]*linetype|[a-z]*groupinheritance|sequenceparticipant|statediagramedgelabelstyle|fixcirclelabeloverlapping|[a-z]*tabsize)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const legacyTextPaddingTargets = [
  'element', 'qualifier', 'node-header', 'node-member', 'node-stereotype', 'participant-stereotype',
  'frame-header', 'frame-label', 'reference-header', 'reference-label',
  'title', 'header', 'footer', 'caption', 'legend',
] as const;
const svgSkinNames = ['svgdimensionstyle', 'pathhovercolor'];
const svgSkin = /^skinparam(?:locked)?\s+(svgdimensionstyle|pathhovercolor)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const linkSkinNames = ['svglinktarget', 'hyperlinkcolor', 'hyperlinkunderline', 'topurl'];
const linkSkin = new RegExp(String.raw`^skinparam(?:locked)?\s+(${linkSkinNames.join('|')})(?:<<([^<>]+)>>)?(?:\s+(.*))?$`, 'id');
const svgInteractive = /^!pragma\s+svginteractive(?:\s+(.*))?$/id;
const sequenceSpanPragma = /^!pragma\s+sequencemessagespan(?:\s+(.*))?$/id;
const skinPrefix = /^skinparam\s+/i;
const flatAnnotationProperty = /^(?:skinparam\s+)?(title|header|footer|caption|legend)(backgroundcolor|bordercolor|linecolor|color|linethickness|borderthickness|thickness|linestyle|fontcolor|fontname|fontstyle|fontsize)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const flatGraphFont = new RegExp(`^skinparam(?:locked)?\\s+(${legacyGraphFontKey})(?:<<([^<>]+)>>)?(?:\\s+(.*))?$`, 'id');
const legacyVisibilityColor = /^icon(public|private|protected|package)(background)?color$/i;
const legacyVisibilityKey = /^(?:classattributeiconsize|icon(?:public|private|protected|package)(?:background)?color|iconiemandatorycolor)$/i;
const flatVisibilitySkin = /^skinparam(?:locked)?\s+(classattributeiconsize|icon(?:public|private|protected|package)(?:background)?color|iconiemandatorycolor)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const stateCaptionFontKey = /^(default|(?:state)?arrow)(fontcolor|fontname|fontsize|fontstyle)$/;
const stateNodeFont = /^skinparam(?:locked)?\s+statefont(color|name|size|style)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const stateCaptionFontDeclaration = /^skinparam(?:locked)?\s+((?:default|(?:state)?arrow)font(?:color|name|size|style))(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const participantFontBlock = '(?:' + participantKinds.join('|') + ')(?:stereotype)?';
const participantFontRole = '(?:sequence)?(?:' + participantFontBlock + '|stereotype)';
const participantFontField = 'font(?:color|name|size|style)';
const participantFontKey = new RegExp('^(' + participantFontRole + ')(' + participantFontField + ')$');
const participantFontTarget = (target: StyleSelector['target']): boolean => target === 'participant' || target === 'participant-stereotype';
const flatParticipantFont = new RegExp(String.raw`^skinparam(?:locked)?\s+(${participantFontRole}${participantFontField})(?:<<([^<>]+)>>)?(?:\s+(.*))?$`, 'id');
const dividerSkinKey = /^(sequence)?divider(fontcolor|fontsize|fontstyle|fontname|backgroundcolor|bordercolor|borderthickness|linestyle)$/i;
const lifelineSkinKey = /^(sequence)?lifeline(backgroundcolor|bordercolor|borderthickness|linestyle|strategy)$/i;
const delaySkinKey = /^(sequence)?delay(fontcolor|fontsize|fontstyle|fontname)$/i;
const frameSkinPaint = /^(?:sequence)?(?:group(?:body|header)?|reference(?:header)?)(backgroundcolor|bordercolor|borderthickness|linestyle)$/i;
const flatSequenceSkin = /^skinparam(?:locked)?\s+((?:sequence)?(?:divider|lifeline|delay|group|reference|note)[a-z]+)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const noteSkinKey = /^note(backgroundcolor|bordercolor|fontcolor|fontname|fontsize|fontstyle|shadowing)$/;
const legacyFramePaintParts: Readonly<Record<string, 'body' | 'tab' | 'outline'>> = {
  sequencegroupbackgroundcolor: 'tab', sequencegroupbodybackgroundcolor: 'body',
  sequencegroupbordercolor: 'outline', sequencegroupborderthickness: 'body',
  sequencereferencebackgroundcolor: 'body', sequencereferenceheaderbackgroundcolor: 'tab',
  sequencereferencebordercolor: 'outline',
};
const packageStyleSkin = /^skinparam(?:locked)?\s+([a-z]*packagestyle|packagetitlealignment)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const actorStyleSkin = /^skinparam(?:locked)?\s+([a-z]*actorstyle)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const responseCaptionSkin = /^skinparam(?:locked)?\s+((?:sequence)?responsemessagebelowarrow)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/i;
const responseCaptionKey = /^(?:sequence)?responsemessagebelowarrow$/;
const messageAlignmentSkin = /^skinparam(?:locked)?\s+(sequencemessagealign|messagealign|sequencereferencealign)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const arrowWidthSkin = /^skinparam(?:locked)?\s+(maxmessagesize|wrapmessagewidth|sequencemaxmessagesize)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const arrowWidthKey = /^(maxmessagesize|wrapmessagewidth)$/;
const legacyArrowColor = /^skinparam(?:locked)?\s+([a-z]*arrowcolor)(?:<<([^<>]*)>>)?(?:\s+(.*))?$/id;
const legacyArrowColorKey = /^[a-z]*arrowcolor$/;
const activityBarSkin = /^skinparam(?:locked)?\s+activitybarcolor(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const compactWorkflowFamilies = ['state', 'activity', 'interaction-overview', 'flowchart'] as const;
const compactCircleRoles = new Set(['circle', 'start', 'end', 'stop']);
const compactBarRoles = new Set(['fork', 'join', 'activitybar']);
const compactHistoryRoles = new Set(['history', 'history*', 'deephistory', 'deephistory*', 'statehistory']);
const compactPaintRoles = new Set([...compactCircleRoles, ...compactBarRoles, ...compactHistoryRoles]);
const compactCircleProperties = new Set(['backgroundcolor', 'linecolor', 'linethickness', 'linestyle']);
type NodePaint = FrameStyle & { shadow?: number; cornerRadius?: number };
type ShadowNode = Pick<DiagramNode, 'id' | 'kind' | 'label' | 'stereotype' | 'stereotypes' |
  'descriptionShape' | 'objectNotation' | 'interfaceNotation'> & { style?: { shadow?: number } };
const shadowHint = 'Use a nonnegative decimal distance such as 4 or 0.';
const activityTerminalSkin = /^skinparam(?:locked)?\s+((?:activity|state)(?:start|end)color)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const terminalPaintKey = /^(?:activity|state)(?:start|end)color$/i;
type PendingTerminalPaint = { rule: StyleRule; value: string; at: SourceLocation; origin: SourceLocation };
const classicShapeSkin = /^skinparam(?:locked)?\s+activityshape(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
type ClassicShapeSetting = { shape: 'octagon' | 'round-box'; qualifier?: string; at: SourceLocation };
const flatSwimlaneSizing = /^skinparam(?:locked)?\s+(swimlanewidth|swimlanewraptitlewidth)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const legacyCaptionFontName = '(?:partition|swimlane(?:title)?|activitydiamond|object(?:attribute)?)font(?:name|size|style|color)';
const legacyCaptionFontKey = new RegExp(`^${legacyCaptionFontName}$`);
const flatLegacyCaptionFont = new RegExp(String.raw`^skinparam(?:locked)?\s+(${legacyCaptionFontName})(?:<<([^<>]+)>>)?(?:\s+(.*))?$`, 'id');
const flatDefaultSize = /^skinparam(?:locked)?\s+defaultfontsize(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;
const legacyClassSizeName = 'class(?:attribute|stereotype)?fontsize';
const legacyClassSizeKey = new RegExp(`^${legacyClassSizeName}$`);
const flatLegacyClassSize = new RegExp(String.raw`^skinparam(?:locked)?\s+(${legacyClassSizeName})(?:<<([^<>]+)>>)?(?:\s+(.*))?$`, 'id');
const workflowDefaultSizeParts = ['node-header', 'node-member', 'node-stereotype', 'edge', 'note'] as const;
const sequenceDefaultSizeParts = ['participant', 'participant-stereotype', 'message', 'note', 'reference-label',
  'reference-header', 'divider', 'delay', 'frame-header', 'frame-label', 'operand', 'box'] as const;
const timingDefaultSizeParts = ['track', 'signal', 'timeline', 'note', 'message', 'edge'] as const;
type GraphSizeFamily = 'class' | 'object' | 'package' | 'component' | 'deployment' | 'use-case' | 'state';
type TimingCaptionSubjects = Pick<Extract<DiagramInput, { type: 'timing' }>, 'timeAxis' | 'tracks' | 'notes'>;
type SwimlaneSizingKey = 'swimlanewidth' | 'swimlanewraptitlewidth';
type SwimlaneSizingValue = { value: string; at: SourceLocation; qualified: boolean };
const isSwimlaneSizing = (key: string): key is SwimlaneSizingKey => key === 'swimlanewidth' || key === 'swimlanewraptitlewidth';
const legacyArrowHead = /^skinparam(?:locked)?\s+arrowheadcolor(?:<<([^<>]*)>>)?(?:\s+(.*))?$/id;
const svgAndLinkSkinScope = String.raw`svg(?:dimension(?:style)?|link(?:target)?)?|path(?:hover(?:color)?)?|hyperlink(?:color|underline)?`;
const nonAnnotationSkinScope = String.raw`default(?:monospaced)?|class(?:attribute|stereotype)?|object(?:attribute)?|${participantFontBlock}|arrow|state(?:diagram)?|package|usecase|swimlane|partition|activity(?:diamond)?|sequence(?:divider|lifeline|delay|${participantFontBlock})?|${svgAndLinkSkinScope}`;
const blockSkinScope = `title|header|footer|caption|legend|${nonAnnotationSkinScope}`;
const skinBlockHead = new RegExp(String.raw`^skinparam\s+(?:(?:${blockSkinScope})(?=\s|<|\{).*?)?\{`, 'i');
const skinBlock = new RegExp(String.raw`^skinparam\s+(?:(${blockSkinScope})(?:<<([^<>]+)>>)?\s*)?\{$`, 'i');
const lockedSkinBlock = new RegExp(String.raw`^skinparamlocked\s+(?:(?:${nonAnnotationSkinScope})(?:<<[^<>]+>>)?\s*)?\{`, 'i');
const svgSubgroup = new RegExp(String.raw`^(${svgAndLinkSkinScope}|dimension(?:style)?|link(?:target)?|style|hover(?:color)?|color)(?:<<([^<>]+)>>)?\s*\{$`, 'i');
const graphSkinSubgroup = new RegExp(String.raw`^(default(?:monospaced)?|class(?:attribute|stereotype)?|object(?:attribute)?|${participantFontBlock}|attribute|stereotype|arrow|state(?:diagram)?|package|usecase|swimlane|activity|diamond|sequence|divider|lifeline|delay)(?:<<([^<>]+)>>)?\s*\{$`, 'i');
const legacyNestedSkinScope = new RegExp(`^(?:default(?:monospaced)?|class(?:attribute|stereotype)?|object(?:attribute)?|(?:sequence)?${participantFontBlock}|arrow|state(?:diagram)?|package|usecase|swimlane|partition|activity(?:diamond)?|sequence(?:divider|delay|lifeline|stereotype)?)$`);
const legacyProperty = /^([a-z][a-z0-9-]*)(?:<<([^<>]+)>>)?\s+(.+)$/id;
type SourcePackageStyle = { value: PackageStyle | SuppressedPackageStencil; at: SourceLocation };
type FrameScope = Pick<StyleSelector, 'diagram' | 'stereotype'>;
type ArrowWidthDeclaration = { width: number; origin: SourceLocation; families: readonly DiagramType[]; stereotypes?: string[] };
type SequenceRoleScope = FrameScope & Pick<StyleSelector, 'stereotypePriority'>;
type SequenceCaptionRole = 'divider' | 'delay';
type NoteStyleRule = Extract<StyleRule, { selector: { target: 'note' } }>;
const sequenceCssRoles = ['separator', 'lifeline', 'delay', 'activationbox'] as const;
type SequenceCssRole = typeof sequenceCssRoles[number];
type FontProperty = 'fontcolor' | 'fontname' | 'fontstyle' | 'fontsize';

const globalFontTextParts = [
  'node-header', 'node-member', 'qualifier', 'node-stereotype', 'edge',
  'participant', 'participant-stereotype', 'message', 'note', 'reference-label', 'reference-header',
  'divider', 'delay', 'frame-header', 'frame-label', 'operand', 'box',
  'track', 'signal', 'timeline', 'title', 'header', 'footer', 'caption', 'legend',
] as const satisfies readonly StyleSelector['target'][];
const fontProperty = (value: string): value is FontProperty =>
  value === 'fontcolor' || value === 'fontname' || value === 'fontstyle' || value === 'fontsize';
type HyperlinkDecorationProperty = 'hyperlinkunderlinethickness' | 'hyperlinkunderlinestyle';
const hyperlinkDecorationProperty = (value: string): value is HyperlinkDecorationProperty =>
  value === 'hyperlinkunderlinethickness' || value === 'hyperlinkunderlinestyle';
const timingRulerStroke = (field: string): boolean => field === 'linecolor' || field === 'linestyle' || field === 'linethickness';


/** PlantUML Style “Current Working Model” passes rules through root,
 * diagram, element and optional stereotype scope to the selected role.
 * https://plantuml.com/style-evolution */
type PartCssScope = { explicit: boolean; families?: readonly DiagramType[]; stereotypes?: string[]; mixed: boolean };

function cssPartScope(scopes: readonly string[], part: string, allowQualifierOnly = false): PartCssScope | undefined {
  const diagrams = new Set<string>();
  let explicit = false;
  let stereotypes: string[] | undefined;
  let mixed = false;
  for (const scope of scopes) {
    const name = scope.toLowerCase();
    if (name === part) explicit = true;
    else if (Object.hasOwn(diagramScopes, name)) diagrams.add(name);
    else if (name !== 'root' && name !== 'element') {
      const alternatives = scope.match(/"(?:[^"]*)"|[^,"]+/g)
        ?.map(value => value.trim()).filter(Boolean).map(value => value.replace(/^"(.*)"$/, '$1'));
      if (!alternatives?.length || alternatives.some(value => !value.startsWith('.'))) return;
      const names = [...new Set(alternatives.map(value => value.slice(1)))];
      if (stereotypes) {
        mixed ||= stereotypes.some(value => !names.includes(value)) || names.some(value => !stereotypes!.includes(value));
        stereotypes = stereotypes.filter(value => names.includes(value));
      } else stereotypes = names;
    }
  }
  if (diagrams.size > 1 || (stereotypes && !explicit && !allowQualifierOnly)) return;
  const [family] = diagrams;
  return { explicit, families: family ? diagramScopes[family] : undefined, stereotypes, mixed };
}

function* portSelectors(scope: PartCssScope): Generator<StyleSelector & { target: 'port' }> {
  for (const diagram of scope.families ?? [undefined]) {
    for (const stereotype of scope.stereotypes ?? [undefined]) {
      yield {
        target: 'port', cascade: 'source-order', ...(diagram && { diagram }),
        ...(stereotype !== undefined && {
          stereotype, stereotypePriority: 'first',
          ...(!diagram && { excludeKinds: ['initial', 'final', 'choice'] }),
        }),
      };
    }
  }
}

// Family detection and structural page splitting ignore stylesheet syntax.
export function createSkinBlockMask(includePageBorder = true): (value: string) => boolean {
  let skinDepth = 0;
  return value => {
    if (skinDepth) {
      if (value === '}') skinDepth--;
      else if (svgSubgroup.test(value) || graphSkinSubgroup.test(value)) skinDepth++;
      return true;
    }
    if (isPageBorderBlock(value) ? includePageBorder : skinBlock.test(value)) {
      skinDepth = 1;
      return true;
    }
    return false;
  };
}

export function outsidePageStyleBlocks(lines: readonly string[]): string[] {
  let stylesheet = false;
  const maskedSkin = createSkinBlockMask();
  return lines.map(line => {
    const value = line.trim();
    if (stylesheet) {
      if (styleClose.test(value)) stylesheet = false;
      return '';
    }
    if (maskedSkin(value)) return '';
    if (styleOpen.test(value)) {
      if (!/<\/style>\s*$/i.test(value)) stylesheet = true;
      return '';
    }
    return line;
  });
}

const conditionalLayoutPragma = /^!pragma\s+useVerticalIf(?=\s|$)\s*(.*)$/id;
const crossContainerPragma = /^!pragma\s+horizontalLineBetweenDifferentPackageAllowed(?:\s+.*)?$/i;

export const isPageStyleDirective = (statement: string): boolean =>
  crossContainerPragma.test(statement) || conditionalLayoutPragma.test(statement) || conditionViewSkin.test(statement) || isGraphAspectPragma(statement) || baseThemeDirective.test(statement) || declaration.test(statement) || svgSkin.test(statement) || linkSkin.test(statement) || svgInteractive.test(statement) || svgSizePragma.test(statement) ||
  flatGraphFont.test(statement) || flatLegacyClassSize.test(statement) || flatParticipantFont.test(statement) || packageStyleSkin.test(statement) || actorStyleSkin.test(statement) || responseCaptionSkin.test(statement) || messageAlignmentSkin.test(statement) ||
  sequenceSpanPragma.test(statement) || arrowWidthSkin.test(statement) || stateNodeFont.test(statement) ||
  classicShapeSkin.test(statement) || activityTerminalSkin.test(statement) || activityBarSkin.test(statement) || flatSwimlaneSizing.test(statement) || flatLegacyCaptionFont.test(statement) || flatDefaultSize.test(statement) || flatSpacing.test(statement) || flatUniformWidth.test(statement) || flatMinimumWidth.test(statement) || legacyArrowColor.test(statement) || legacyArrowHead.test(statement) ||
  (skinPrefix.test(statement) && flatAnnotationProperty.test(statement)) || isPageBorderDirective(statement);

/** PlantUML “Use styles with CSS” lists Margin as a style property.
 * CSS 2.1 §8.3 supplies the one-to-four-value side order. This source
 * dialect accepts integer distances and selects zero for other spellings.
 * https://plantuml.com/style-evolution
 * https://www.w3.org/TR/CSS2/box.html#margin-properties */
function marginValue(value: string): BoxSpacing | undefined {
  if (!/^\d+(?:\s+\d+){0,3}$/.test(value)) return;
  const [top, second, bottom = top, left = second] = value.split(/\s+/).map(Number);
  return second === undefined ? top : { top: top!, right: second, bottom: bottom!, left: left! };
}

function annotationsForRole(role: AnnotationRole | 'root', scoped: boolean): readonly AnnotationRole[] {
  return role === 'root' ? scoped ? ['legend'] : annotationRoles : [role];
}

export class TextPageStyles {
  readonly rules: StyleRule[] = [];
  readonly diagnostics: Diagnostic[] = [];
  responseCaptionBelowAt?: SourceLocation;
  private messageLabelSpan?: 'participants' | 'diagram';
  private readonly terminalPaint: PendingTerminalPaint[] = [];
  private readonly invalidShadows: { rules: readonly StyleRule[]; at: SourceLocation }[] = [];
  private readonly packageStyleSettings: SourcePackageStyle[] = [];
  private hiddenPackageStyle?: SourcePackageStyle;
  private packageStyleScopeLine = Infinity;
  private readonly invalidFrameShadows: { rules: readonly StyleRule[]; at: SourceLocation }[] = [];
  private readonly classicActivityShapes: ClassicShapeSetting[] = [];
  private readonly conditionViewSettings: ConditionViewSetting[] = [];
  workflowConditionViews: WorkflowConditionViews = {};
  private conditionalLayout?: { layout: 'horizontal' | 'vertical'; fallback: boolean; at: SourceLocation };
  error?: Diagnostic;
  private readonly border: TextPageBorder;
  private readonly graphSpacing = new TextGraphSpacing();
  private readonly layoutEngine = new TextLayoutEngine();
  private readonly layoutTrace = new TextLayoutTrace();
  private readonly graphAspect = new TextGraphAspect();
  private readonly edgeRouting = new TextEdgeRouting();
  private readonly inheritanceGrouping = new TextInheritanceGrouping();
  private readonly uniformWidth = new TextUniformWidth();
  private readonly graphHeadPaint = new TextGraphHeadPaint((message, origin, hint) => this.warning(message, origin, hint));
  private readonly svg: SvgExportOptions = {};
  private readonly linkOptions: HyperlinkOptions = {};
  private theme?: string;
  private colorMode?: ColorMode;
  private genericDisplay?: { value: NonNullable<GraphDiagram['templateDisplay']>; at: SourceLocation };
  private stateCaptionPlacement?: { inline: boolean; at: SourceLocation };
  private stateCaptionDefaultStyle?: { text: TextStyle; at: SourceLocation; origin: SourceLocation };
  private stateTransitions?: readonly DiagramEdge[];
  private participantUnderline?: { enabled: boolean; location: SourceLocation };
  private readonly interfaceLabelBalance: { raw: string; at: SourceLocation }[] = [];
  private stereotypeDelimiters?: Diagram['stereotypeDelimiters'];
  private readonly sourceHyperlinks = new Map<string, { link: Hyperlink; scope: 'diagram' | 'member' }>();
  private firstHyperlinkBase?: { prefix: string; at?: SourceLocation };
  private topUrlOrigin?: SourceLocation;
  private readonly sequenceCaptions = new Set<SequenceCaptionRole>();
  private timingCaptions?: TimingCaptionSubjects;
  private readonly overflowingFontSizes = new Map<SourceLocation, StyleRule[]>();
  private workflowDefaultSizeRule?: StyleRule;
  private readonly sequenceDefaultSizeErrors = new Set<SourceLocation>();
  private readonly timingDefaultSizeErrors = new Set<SourceLocation>();
  private readonly classifierDefaultSizes: { origin: SourceLocation; rawOverflow: boolean }[] = [];
  private readonly graphSizeErrors = new Set<SourceLocation>();
  private graphEdges: readonly DiagramEdge[] = [];
  private readonly descriptionFontRules = new Set<StyleRule>();
  private graphNodes?: readonly DiagramNode[];
  private readonly swimlaneSizing: (SwimlaneSizingValue & { key: SwimlaneSizingKey })[] = [];
  private readonly arrowWidths: Record<'legacy' | 'css', ArrowWidthDeclaration[]> = { legacy: [], css: [] };
  private boxPadding?: { value: number; at: SourceLocation };
  private readonly pendingWidths: { width: number; location: SourceLocation; valueLocation: SourceLocation; family?: readonly DiagramType[] }[] = [];
  private visibilitySize?: { raw: string; at: SourceLocation };
  private captionTabSize?: { overflow: boolean; at: SourceLocation };
  private legacyTextPadding?: { value: number; at: SourceLocation };
  private readonly sourceNoticeRows = new Map<string, SourceLocation>();

  constructor(private readonly lines: readonly string[], private readonly map: SourceMap,
    private readonly options: { workflowMargin?: boolean; borderSettings?: TextPageBorderSettings; ownedPorts?: boolean; sequence?: boolean; timing?: boolean; state?: boolean; classicActivity?: boolean; graphFontSize?: GraphSizeFamily } = {}) {
    this.border = new TextPageBorder(lines, map, this.diagnostics, options.borderSettings);
  }

  /** PlantUML Sequence, “Changing padding”. The last global value
   * supplies both sides of each visible membership boundary.
   * https://plantuml.com/sequence-diagram */
  finishBoxBoundaryPadding(hasBoxes: boolean, diagnostics = this.diagnostics): number | undefined {
    const setting = this.boxPadding;
    if (setting === undefined) return;
    if (!hasBoxes) {
      diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-style-noop', path: '$', location: setting.at,
        message: 'BoxPadding has no spacing effect without participant boxes in a Sequence diagram.',
        hint: 'Use box and end box to group Sequence participants.',
      }, this.lines));
      return;
    }
    this.map.boxBoundaryPadding = setting.at;
    return setting.value;
  }

  /** PlantUML style scope follows the drawn interaction frames. A
   * later winning value can clear an earlier malformed shadow.
   * https://plantuml.com/style-evolution */
  finishFrameShadows(events: readonly SequenceEventInput[], type: DiagramType = 'sequence',
    graphNodes: readonly ShadowNode[] = []): void {
    if (!this.invalidFrameShadows.length || this.error) return;
    const kinds = new Set<string>();
    let reference = false;
    function collect(rows: readonly SequenceEventInput[]) {
      for (const row of rows) {
        if (row.type === 'group') {
          if (row.notation !== 'partition') kinds.add('group');
          collect(row.events);
        } else if (row.type === 'fragment') {
          kinds.add(row.operator);
          for (const operand of row.operands) collect(operand.events);
        } else if (row.type === 'reference') reference = true;
      }
    }
    collect(events);
    const ordered = orderedDiagramRules({ type, styleRules: this.rules });
    const winner = (target: 'frame' | 'reference', subject: Parameters<typeof matchingStyleRules>[1]) =>
      matchingStyleRules(ordered, subject).filter(rule => (rule.selector.target === 'element' || rule.selector.target === target)
        && 'shadow' in rule.style && rule.style.shadow !== undefined).at(-1);
    const winners = new Set([...kinds].map(kind => winner('frame', { kind, notation: 'interaction-frame' })));
    if (reference) winners.add(winner('reference', {}));
    if (graphNodes.length) {
      const nodeRules = ordered.filter(rule => (rule.selector.target === 'node' || rule.selector.target === 'element')
        && 'shadow' in rule.style && rule.style.shadow !== undefined);
      for (const node of graphNodes) {
        if (node.style?.shadow === undefined) winners.add(matchingGraphTextRules(nodeRules, node, node).at(-1));
      }
    }
    for (const { rules, at } of this.invalidFrameShadows) {
      if (rules.some(rule => winners.has(rule))) {
        this.error = this.syntax('Shadowing needs a finite decimal distance.', at, shadowHint);
        return;
      }
      this.warning('This invalid Shadowing value is inactive on the current shapes or overridden by a later rule.', at, shadowHint);
    }
  }

  get participantUnderlineAt(): SourceLocation | undefined {
    return this.participantUnderline?.enabled ? this.participantUnderline.location : undefined;
  }

  /** PlantUML “Specific SkinParameter for Link”, topurl. The compact
   * reader captures the preceding base at its first owner clause,
   * including an absolute URL, tooltip or admitted inactive port URL.
   * Inline display markup inherits the final diagram-wide prefix.
   * https://plantuml.com/link */
  noteHyperlink(): void {
    this.firstHyperlinkBase ??= { prefix: this.linkOptions.topUrl ?? '', at: this.topUrlOrigin };
  }

  bindHyperlink(path: string, link: Hyperlink, at: SourceLocation, scope: 'diagram' | 'member' = 'diagram'): void {
    if (scope === 'diagram') this.noteHyperlink();
    this.sourceHyperlinks.set(path, { link, scope });
    this.map[path] = at;
  }

  finishSourceLinks(): void {
    if (this.linkOptions.topUrl === undefined) return;
    for (const [path, { link, scope }] of this.sourceHyperlinks) {
      if (link.href === undefined || link.baseUrl !== undefined || hasHyperlinkScheme(link.href)) continue;
      // Triple-bracket member clauses stay relative to the document and
      // do not capture the prefix used by node or relationship clauses.
      const base = scope === 'diagram' ? this.firstHyperlinkBase : undefined;
      link.baseUrl = base?.prefix ?? '';
      this.map[path + '.baseUrl'] = base?.at ?? this.map[path]!;
    }
  }

  finishGraphHeadPaint(type: DiagramType, edges: readonly DiagramEdge[]): Diagnostic | undefined {
    const overflow = this.graphHeadPaint.apply(type, edges, this.map, maxStyleRules - this.rules.length, (id, style, origin, colorScheme) => {
      const rule: StyleRule = { selector: { target: 'edge', id }, style, ...(colorScheme && { colorScheme }) };
      const path = this.recordRule(rule, origin);
      this.map[path + '.selector.id'] = origin;
      this.map[path + '.style.headColor'] = origin;
      if (style.headGradient) this.map[path + '.style.headGradient'] = origin;
      if (colorScheme) this.map[path + '.colorScheme'] = origin;
    });
    if (overflow) return withSourceContext({
      severity: 'error', code: 'text-unsupported', path: 'styleRules', location: overflow,
      message: `Conditional arrow-head defaults exceed the ${maxStyleRules}-rule model limit.`,
      hint: 'Reduce the number of styled connectors or split the source into independent diagrams.',
    }, this.lines);
  }

  /** PlantUML State, “Edge Label Style”. The final unqualified setting
   * covers earlier transitions. A per-arrow choice keeps its own origin.
   * https://plantuml.com/state-diagram */
  applyStateCaptionPlacement(edges: readonly DiagramEdge[]): void {
    this.stateTransitions = edges;
    const setting = this.stateCaptionPlacement;
    if (setting?.inline) edges.forEach((edge, index) => {
      if (edge.kind !== 'transition' || edge.labelPlacement !== undefined) return;
      edge.labelPlacement = 'node';
      this.map[`edges.${index}.labelPlacement`] = setting.at;
    });
    const emphasis = this.stateCaptionDefaultStyle;
    if (!emphasis) return;
    if (edges.some(edge => edge.labelPlacement === 'node' && (edge.trigger || edge.guard || edge.effect || edge.label))) {
      this.recordRoleStyle({ selector: { target: 'edge', diagram: 'state', labelPlacement: 'node', cascade: 'source-order' },
        style: { text: emphasis.text } }, emphasis.origin, emphasis.at);
    } else this.warning('DefaultFontStyle has no effect on adjacent State captions.', emphasis.at,
      'Use ArrowFontStyle or a stylesheet arrow selector for adjacent captions.');
  }

  noteSequenceCaption(role: SequenceCaptionRole): void {
    this.sequenceCaptions.add(role);
  }

  noteTimingCaptions(input: TimingCaptionSubjects): void {
    this.timingCaptions = input;
  }

  /** Inkstick's compact base appearance sets one document field.
   * PlantUML's !theme is an independent preprocessing directive.
   * Preserve the spelt value for canonical schema validation. */
  readTheme(statement: string, location: SourceLocation): boolean {
    const match = baseThemeDirective.exec(statement);
    if (!match) return false;
    const at = { ...location, column: location.column + (match.indices![1]?.[0] ?? statement.length) };
    const keywordOrigin = this.options.timing || this.options.workflowMargin;
    const origin = keywordOrigin ? location : at;
    if (this.theme !== undefined || keywordOrigin && match[1] === undefined) {
      this.error = withSourceContext({
        severity: 'error', code: 'text-syntax', path: '$',
        message: this.theme !== undefined ? 'Duplicate theme declaration.' : 'Expected a value after theme.',
        location: this.theme !== undefined ? origin : at,
      }, this.lines);
    } else {
      this.theme = match[1] ?? '';
      this.map.theme = origin;
    }
    return true;
  }

  read(statement: string, location: SourceLocation): boolean {
    // The historical PlantUML switch guarded Graphviz ranks spanning
    // clusters. Current native DOT and measured geometry are unchanged.
    // Keep the warning at the authored directive and retain the link's
    // existing placement preference across containers.
    // https://forum.plantuml.net/4418
    if (crossContainerPragma.test(statement)) {
      this.diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-pragma-noop', path: '$', location,
        message: 'This legacy cross-container layout switch is accepted without changing layout, matching the pinned native dialect.',
        hint: 'Express link direction with -left->, -right->, -up-> or -down->. See docs/cross-container-layout.md.',
      }, this.lines));
      return true;
    }
    const view = conditionViewSkin.exec(statement);
    if (view) {
      const key = view[1]!.toLowerCase();
      const value = view[3]?.trim();
      const at = { ...location, column: location.column + (view.indices![3]?.[0] ?? view.indices![1]![0]) };
      if (!value) this.error = this.syntax('A condition view declaration needs a value.', location, 'Use inside, diamond or hline.');
      else if (isConditionViewParameter(key)) this.conditionViewSettings.push({ key, value, location: at, qualified: view[2] !== undefined });
      return true;
    }
    const conditional = conditionalLayoutPragma.exec(statement);
    if (conditional) {
      const value = conditional[1]!.trim().toLowerCase();
      this.conditionalLayout = {
        layout: value === 'on' || value === 'true' ? 'vertical' : 'horizontal',
        fallback: !['on', 'off', 'true', 'false'].includes(value),
        at: { ...location, column: location.column + conditional.indices![1]![0] },
      };
      return true;
    }
    if (this.graphAspect.read(statement, location)) return true;
    if (this.layoutTrace.read(statement,location)) return true;
    const engine = this.layoutEngine.read(statement, location);
    if (engine !== undefined) {
      if (engine !== true) this.error = withSourceContext(engine, this.lines);
      return true;
    }
    if (mediaStart.test(statement)) {
      this.error = {
        ...this.syntax('Unsupported wrapper "@media".', location, 'Place color media queries inside <style> and </style>.'),
        code: 'text-unsupported',
      };
      return true;
    }
    const width = readSvgWidthPragma(statement, location, this.svg.textWidths);
    if (width) {
      if (width.sample) {
        const {target,targetLocation,widthLocation,table} = width.sample;
        this.svg.textWidths = table;
        this.map['exportOptions.svg.textWidths'] = targetLocation;
        this.map['exportOptions.svg.textWidths.' + target] = widthLocation;
      }
      if (width.diagnostic) {
        const diagnostic = withSourceContext(width.diagnostic, this.lines);
        if (diagnostic.severity === 'error') this.error = diagnostic;
        else this.diagnostics.push(diagnostic);
      }
      return true;
    }
    const interaction = svgInteractive.exec(statement);
    if (interaction) {
      const value = interaction[1] ?? '';
      const at = { ...location, column: location.column + (interaction.indices![1]?.[0] ?? statement.length) };
      // PlantUML SVG, “Interactive SVG”, uses a literal true pragma.
      // Diagram readers shield display bodies before calling this method.
      // https://plantuml.com/svg
      this.svg.interactive = value.toLowerCase() === 'true';
      this.map['exportOptions.svg.interactive'] = at;
      if (!/^(true|false)$/i.test(value)) this.diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-style-noop', path: 'exportOptions.svg', location: at,
        message: 'svgInteractive uses the native false fallback; use true or false explicitly.',
      }, this.lines));
      return true;
    }
    if (this.readSequenceSpan(statement, location)) return true;
    const visibility = flatVisibilitySkin.exec(statement);
    if (visibility) {
      const value = visibility[3];
      if (value === undefined) this.error = this.syntax('A visibility icon property needs a value.', location,
        'Write skinparam ClassAttributeIconSize 0 or skinparam IconPrivateColor Navy.');
      else this.assignLegacyVisibility(visibility[1]!.toLowerCase(), value,
        { ...location, column: location.column + visibility.indices![3]![0] }, visibility[2]);
      return true;
    }
    const bar = activityBarSkin.exec(statement);
    if (bar) {
      if (!bar[2]) this.error = this.syntax('ActivityBarColor needs a value.', location,
        'Write skinparam ActivityBarColor LightBlue.');
      else this.assignActivityBarPaint(bar[2], location, bar[1]);
      return true;
    }
    const terminal = activityTerminalSkin.exec(statement);
    if (terminal) {
      if (!terminal[3]) this.error = this.syntax('A terminal color property needs a value.', location,
        'Write skinparam ActivityStartColor LightBlue or skinparam ActivityEndColor SeaGreen.');
      else this.assignTerminalPaint(terminal[1]!.toLowerCase(), terminal[3], location,
        { ...location, column: location.column + terminal.indices![3]![0] }, terminal[2]);
      return true;
    }
    const actionShape = classicShapeSkin.exec(statement);
    if (actionShape) {
      if (!actionShape[2]) this.error = this.syntax('A classic activityShape property needs a value.', location,
        'Write skinparam activityShape octagon or roundBox.');
      else this.assignClassicActivityShape(actionShape[2],
        { ...location, column: location.column + actionShape.indices![2]![0] }, actionShape[1]);
      return true;
    }
    const svg = svgSkin.exec(statement);
    if (svg) {
      if (svg[3]) this.assignSvgSkinProperty(svg[1]!.toLowerCase(), svg[3],
        { ...location, column: location.column + svg.indices![3]![0] }, Boolean(svg[2]));
      else this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location);
      return true;
    }
    const link = linkSkin.exec(statement);
    if (link) {
      const value = link[3];
      if (value) this.assignLegacyLinkProperty(link[1]!.toLowerCase(), value, location,
        { ...location, column: location.column + link.indices![3]![0] }, link[2]);
      else this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location);
      return true;
    }
    const metadata = skinPrefix.test(statement) ? flatAnnotationProperty.exec(statement) : null;
    if (metadata) {
      this.readFlatAnnotationProperty(metadata, statement.length, location);
      return true;
    }
    const packageStyle = packageStyleSkin.exec(statement);
    if (packageStyle) {
      const key = packageStyle[1]!.toLowerCase(), value = packageStyle[3];
      if (!value) this.error = this.syntax('A Package view property needs a value.', location,
        'Write skinparam packageStyle folder or another Package stencil.');
      else {
        const at = { ...location, column: location.column + packageStyle.indices![3]![0] };
        if (key === 'packagestyle') this.assignPackageStyle(value, at, packageStyle[2]);
        else if (key === 'packagetitlealignment') this.warnPackageTitleAlignment(at);
        else this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
      }
      return true;
    }
    const actorStyle = actorStyleSkin.exec(statement);
    if (actorStyle) {
      const key = actorStyle[1]!.toLowerCase(), value = actorStyle[3];
      if (!value) this.error = this.syntax('ActorStyle needs a value.', location,
        'Write skinparam actorStyle stickman, awesome or hollow.');
      else if (key !== 'actorstyle') this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
      else this.assignActorStyle(value, location,
        { ...location, column: location.column + actorStyle.indices![3]![0] }, actorStyle[2]);
      return true;
    }
    const captionPolicy = responseCaptionSkin.exec(statement);
    if (captionPolicy) {
      const value = captionPolicy[3];
      if (!value) this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location,
        'Write skinparam Property value, or open a multiline block with { and put its closing } on a separate line.');
      else this.assignResponseCaption(value, location, Boolean(captionPolicy[2]) || captionPolicy[1]!.toLowerCase().startsWith('sequence'));
      return true;
    }
    const messageAlignment = messageAlignmentSkin.exec(statement);
    if (messageAlignment) {
      const key = messageAlignment[1]!.toLowerCase(), value = messageAlignment[3];
      if (!value) this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location,
        'Write skinparam sequenceMessageAlign left, center, right or direction.');
      else if (key !== 'sequencemessagealign') this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
      else this.assignMessageAlignment(value, { ...location, column: location.column + messageAlignment.indices![3]![0] },
        'legacy', messageAlignment[2] !== undefined);
      return true;
    }
    const arrowHead = legacyArrowHead.exec(statement);
    if (arrowHead) {
      const value = arrowHead[2];
      if (!value) this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location,
        'Write skinparam Property value, or open a multiline block with { and put its closing } on a separate line.');
      else this.assignArrowHead(value, { ...location, column: location.column + arrowHead.indices![2]![0] },
        {}, arrowHead[1] !== undefined);
      return true;
    }
    const arrowColor = legacyArrowColor.exec(statement);
    if (arrowColor) {
      const value = arrowColor[3];
      if (!value) this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location,
        'Write skinparam Property value, or open a multiline block with { and put its closing } on a separate line.');
      else this.assignLegacyArrowColor(arrowColor[1]!.toLowerCase(), value, location, arrowColor[2]);
      return true;
    }
    const arrowWidth = arrowWidthSkin.exec(statement);
    if (arrowWidth) {
      const key = arrowWidth[1]!.toLowerCase(), value = arrowWidth[3];
      if (!value) this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location,
        'Write skinparam Property value, or open a multiline block with { and put its closing } on a separate line.');
      else if (!arrowWidthKey.test(key)) this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
      else this.assignLegacyArrowWidth(key, value,
        { ...location, column: location.column + arrowWidth.indices![3]![0] }, arrowWidth[2] !== undefined);
      return true;
    }
    const sequenceStyle = flatSequenceSkin.exec(statement);
    if (sequenceStyle) {
      const key = sequenceStyle[1]!.toLowerCase();
      const value = sequenceStyle[3];
      if (value !== undefined && this.assignLegacySequenceStyle(key, value, location,
        { ...location, column: location.column + sequenceStyle.indices![3]![0] }, sequenceStyle[2])) return true;
      if (value === undefined && (dividerSkinKey.test(key) || lifelineSkinKey.test(key) || delaySkinKey.test(key) ||
        frameSkinPaint.test(key) || this.options.sequence && noteSkinKey.test(key))) {
        this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location);
        return true;
      }
    }
    const participantFont = flatParticipantFont.exec(statement);
    if (participantFont) {
      const value = participantFont[3];
      if (value === undefined) {
        this.error = this.syntax('A skinparam property needs a value; blocks need separate closing lines.', location,
          'Write skinparam ParticipantFontSize 20 or use a multiline skinparam block.');
        return true;
      }
      const at = { ...location, column: location.column + participantFont.indices![3]![0] };
      if (this.assignLegacyParticipantTypography(participantFont[1]!.toLowerCase(), value, location, at, participantFont[2])) return true;
    }
    const graphFont = flatGraphFont.exec(statement);
    const stateNode = stateNodeFont.exec(statement);
    if (stateNode) {
      const field = stateNode[1]!.toLowerCase();
      const value = stateNode[3];
      if (!value) this.error = this.syntax('A State font property needs a value.', location,
        'Write skinparam StateFontSize 19 or a State font name, color or style.');
      else this.assignStateNodeTypography('font' + field, value, location,
        { ...location, column: location.column + stateNode.indices![3]![0] }, stateNode[2]);
      return true;
    }
    const stateFont = this.options.state && stateCaptionFontDeclaration.exec(statement);
    if (stateFont) {
      const value = stateFont[3];
      if (!value) this.error = this.syntax('A skinparam font property needs a value.', location, 'Write skinparam ArrowFontSize 20.');
      else this.assignStateCaptionFont(stateFont[1]!.toLowerCase(), value, location,
        { ...location, column: location.column + stateFont.indices![3]![0] }, stateFont[2]);
      return true;
    }
    if (graphFont) {
      const value = graphFont[3];
      const valueLocation = { ...location, column: location.column + (graphFont.indices![3]?.[0] ?? statement.length) };
      if (!value) this.error = this.missingFont(location);
      else this.assignLegacyGraphFont(graphFont[1]!.toLowerCase(), value, location, valueLocation, graphFont[2]);
      return true;
    }
    const minimum = flatMinimumWidth.exec(statement);
    if (minimum) {
      const value = minimum[3];
      const at = { ...location,column:location.column+(minimum.indices![3]?.[0] ?? statement.length) };
      if (value === undefined) this.error = this.syntax('minClassWidth needs a value.',at,'Use a finite nonnegative width.');
      else this.assignMinimumWidth(value,at,minimum[2],Boolean(minimum[1]));
      return true;
    }
    const uniform = flatUniformWidth.exec(statement);
    if (uniform) {
      const value = uniform[3];
      const origin = { ...location, column: location.column + (uniform.indices![3]?.[0] ?? statement.length) };
      if (value === undefined) this.error = this.syntax('sameClassWidth needs a value.',origin,'Use unquoted true or false.');
      else this.uniformWidth.add(value,uniform[2] === undefined ? origin : location,Boolean(uniform[1] || uniform[2]));
      return true;
    }
    const laneSizing = flatSwimlaneSizing.exec(statement);
    if (laneSizing) {
      const [, spelling, qualifier, value] = laneSizing;
      const key = spelling!.toLowerCase() as SwimlaneSizingKey;
      const at = { ...location, column: location.column + (laneSizing.indices![3]?.[0] ?? statement.length) };
      if (value === undefined) this.error = this.syntax('A swimlane sizing property needs a value.', location,
        'Use same or a positive whole number for width, and an integer for title wrapping.');
      else this.swimlaneSizing.push({ key, value, at, qualified: qualifier !== undefined });
      return true;
    }
    const captionFont = flatLegacyCaptionFont.exec(statement);
    if (captionFont) {
      const [, spelling, stereotype, value] = captionFont;
      if (value === undefined) this.error = this.missingFont(location);
      else this.assignLegacyCaptionFont(spelling!.toLowerCase(), value, location,
        { ...location, column: location.column + captionFont.indices![3]![0] }, stereotype);
      return true;
    }
    const defaultSize = (this.options.workflowMargin || this.options.classicActivity || this.options.graphFontSize || this.options.sequence || this.options.timing) && flatDefaultSize.exec(statement);
    if (defaultSize) {
      const [, stereotype, value] = defaultSize;
      if (value === undefined) this.error = this.missingFont(location);
      else this.assignDefaultSize(value, location,
        { ...location, column: location.column + defaultSize.indices![2]![0] }, stereotype);
      return true;
    }
    const classSize = this.options.graphFontSize === 'class' && flatLegacyClassSize.exec(statement);
    if (classSize) {
      const [, key, stereotype, value] = classSize;
      if (value === undefined) this.error = this.missingFont(location);
      else this.assignClassRoleSize(key!.toLowerCase(), value, location,
        { ...location, column: location.column + classSize.indices![3]![0] }, stereotype);
      return true;
    }
    const gap = flatSpacing.exec(statement);
    if (gap) {
      const name = gap[1]!.toLowerCase();
      const value = gap[3];
      const origin = { ...location, column: location.column + (gap.indices![3]?.[0] ?? statement.length) };
      if (!value) this.error = this.syntax('A graph spacing declaration needs a value.', origin, 'Use skinparam nodesep 30 or skinparam ranksep 90.');
      else if (isGraphSpacing(name)) this.graphSpacing.add(name, value, origin, gap[2] !== undefined);
      return true;
    }
    const match = declaration.exec(statement);
    if (!match) {
      const consumed = this.border.read(statement, location);
      this.error = this.border.error;
      return consumed;
    }
    const key = match[1]!.toLowerCase();
    const value = match[3];
    const valueColumn = value ? match.indices![3]![0] : statement.length;
    const valueLocation = { ...location, column: location.column + valueColumn };
    if (!value) {
      const message = 'A skinparam property needs a value; blocks need separate closing lines.';
      if (key === 'defaultfontname') this.error = this.missingFont(location);
      else if (key.endsWith('defaultmonospacedfontname') || key.endsWith('handwritten') || key === 'guillemet' || key === 'sequenceparticipant' || key === 'statediagramedgelabelstyle' || key === 'fixcirclelabeloverlapping' || key.endsWith('linetype') || key.endsWith('groupinheritance') || key.endsWith('tabsize')) this.error = this.syntax(message, location,
        'Write skinparam Property value, or open a multiline block with { and put its closing } on a separate line.');
      else this.error = this.syntax(message, valueLocation);
      return true;
    }
    return this.assignLegacyPageProperty(key, value, location, valueLocation, Boolean(match[2]));
  }

  /** PlantUML Sequence, “Message text spans beyond the involved
   * participants”. Apply the final case-insensitive switch to the whole
   * Sequence. Keep the physical value origin through macro expansion.
   * https://plantuml.com/sequence-diagram */
  private readSequenceSpan(statement: string, location: SourceLocation): boolean {
    const pragma = sequenceSpanPragma.exec(statement);
    if (!pragma) return false;
    if (!this.options.sequence) {
      this.diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-pragma-noop', path: '$', location,
        message: 'sequenceMessageSpan has no effect in this diagram family.',
        hint: 'Use this presentation switch with sequence conversations.',
      }, this.lines));
      return true;
    }
    const value = pragma[1]?.toLowerCase() ?? '';
    const origin = { ...location, column: location.column + (pragma.indices![1]?.[0] ?? statement.length) };
    this.messageLabelSpan = value === 'true' || value === 'on' ? 'diagram' : 'participants';
    this.map.messageLabelSpan = origin;
    if (!['true', 'on', 'false', 'off'].includes(value)) this.diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-pragma-fallback', path: '$', location: origin,
      message: 'This sequenceMessageSpan value keeps captions constrained to their participants in the pinned dialect.',
      hint: 'Use !pragma sequenceMessageSpan true/on or false/off.',
    }, this.lines));
    return true;
  }

  /** PlantUML Language Reference Guide 1.2025.0 §1.6.1 documents the
   * Sequence switch. The final unqualified value controls source arrows
   * across their whole document, including arrows written before it.
   * https://pdf.plantuml.net/1.2025.0/PlantUML_Language_Reference_Guide_en.pdf */
  private assignResponseCaption(value: string, location: SourceLocation, qualified: boolean): void {
    if (!this.options.sequence) {
      this.warning('ResponseMessageBelowArrow has no effect outside sequence messages.', location);
    } else if (qualified) {
      this.warning('This qualified ResponseMessageBelowArrow form has no native caption effect.', location);
    } else {
      this.responseCaptionBelowAt = value.toLowerCase() === 'true' ? location : undefined;
      if (!/^(true|false)$/i.test(value)) this.warning('This ResponseMessageBelowArrow value selects the native false fallback.', location);
    }
  }

  /** PlantUML Skinparam “Text Alignment” and Language Reference Guide
   * 1.2025.0 §1.6 describe the physical sides and direction choices.
   * In the pinned native renderer the legacy reverseDirection spelling
   * falls back to left. Arrow CSS uses it to select the receiving side.
   * https://plantuml.com/skinparam */
  private assignMessageAlignment(value: string, location: SourceLocation, dialect: 'legacy' | 'css', qualified = false): void {
    if (qualified) {
      this.warning('Qualified sequencemessagealign has no native alignment effect.', location);
      return;
    }
    const style = this.messageAlignmentStyle(value, location, dialect);
    this.recordRoleStyle({ selector: { target: 'message', diagram: 'sequence', cascade: 'source-order' }, style }, location, location);
  }

  private messageAlignmentStyle(value: string, location: SourceLocation, dialect: 'legacy' | 'css') {
    const token = value.toLowerCase();
    const alignment = token === 'right' || token === 'center' ? token : 'left';
    const messageLabelAlignment = token === 'direction' ? 'source' : token === 'reversedirection' && dialect === 'css' ? 'target' : alignment;
    if (token === 'reversedirection' && dialect === 'legacy')
      this.warning('The pinned native message-alignment skin parameter uses the left fallback for reverseDirection.', location);
    else if (!['left', 'center', 'right', 'direction', 'reversedirection'].includes(token))
      this.warning('This alignment value selects the native left fallback on lenient text consumers.', location);
    return { text: { alignment }, messageLabelAlignment } as const;
  }

  /** PlantUML Sequence “Text wrapping” and Style “Current Working
   * Model”. Legacy values use their magnitude. CSS accepts quoted
   * integers and disables automatic wrapping at zero or below.
   * https://plantuml.com/sequence-diagram
   * https://plantuml.com/style-evolution */
  private recordArrowWidth(value: string, origin: SourceLocation, dialect: 'legacy' | 'css',
    families: readonly DiagramType[], stereotypes?: string[]): void {
    const integer = dialect === 'css' ? value.replace(/^"(.*)"$/, '$1') : value;
    const parsed = /^[+-]?\d+$/.test(integer) ? Number(integer) : NaN;
    let width = 0;
    if (!Number.isFinite(parsed)) {
      this.warning('This wrapping value selects the native zero fallback (authored line breaks only).', origin,
        'Use an integer logical-pixel width such as 160, or 0 to disable automatic wrapping.');
    } else {
      width = dialect === 'legacy' ? Math.abs(parsed) : Math.max(0, parsed);
      if (parsed < 0 || value !== integer)
        this.warning('This wrapping value uses native integer/quote/sign normalization.', origin,
          'Prefer a nonnegative integer width. Negative CSS sequence-arrow widths disable automatic wrapping.');
    }
    this.arrowWidths[dialect].push({ width, origin, families, stereotypes });
  }

  private assignLegacyArrowWidth(key: string, value: string, at: SourceLocation, qualified: boolean): void {
    if (qualified) {
      this.warning(`Skinparam ${key} has no native wrapping effect in this scope.`, at,
        'Use global wrapWidth/maxMessageSize/wrapMessageWidth or CSS note MaximumWidth.');
      return;
    }
    this.recordArrowWidth(value, at, 'legacy', ['sequence', ...graphTypes]);
  }

  /** PlantUML SVG, “Specific Skin Parameters for SVG”. Dimension style
   * uses a literal false token and invalid hover colors resolve to white.
   * Qualifiers leave these global settings intact.
   * https://plantuml.com/svg */
  private assignSvgSkinProperty(key: string, value: string, location: SourceLocation, qualified: boolean): boolean {
    if (!svgSkinNames.includes(key)) return false;
    const path = 'exportOptions.svg';
    let message: string | undefined;
    if (qualified) {
      message = `Stereotype-qualified ${key} has no native SVG effect; use the global property.`;
    } else if (key === 'svgdimensionstyle') {
      this.svg.dimensionStyle = value.toLowerCase() !== 'false';
      this.map[path + '.dimensionStyle'] = location;
      if (!/^(true|false)$/i.test(value)) message = 'svgDimensionStyle uses the native true fallback; use true or false explicitly.';
    } else {
      const color = colorHex(value);
      this.svg.hoverColor = color ?? '#ffffff';
      this.map[path + '.hoverColor'] = location;
      if (!color) message = `Unknown pathHoverColor ${value.slice(0, 80)} uses the native white fallback; use a CSS color or hexadecimal value.`;
    }
    if (message) this.diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-style-noop', path, message, location }, this.lines));
    return true;
  }

  /** PlantUML “Specific SkinParameter for Link” and the SVG guide's
   * “Specific Skin Parameters for SVG” define the legacy link defaults.
   * Root properties apply to the whole view. A stereotype qualifier
   * narrows caption paint to matching elements with the same value checks.
   * https://plantuml.com/link
   * https://plantuml.com/svg */
  private assignLegacyLinkProperty(key: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, qualifier?: string): boolean {
    switch (key) {
      case 'topurl':
        if (!supportedHyperlinkTarget(value)) this.error = {
          ...this.syntax('This hyperlink base is not supported.', valueLocation, 'Use a passive URL or a relative document prefix.'),
          code: 'text-unsupported',
        };
        else if (qualifier !== undefined) this.warning('Stereotype-qualified topurl has no native link navigation effect; use the global parameter.', location);
        else {
          this.linkOptions.topUrl = value;
          this.topUrlOrigin = location;
          this.map['linkOptions.topUrl'] = valueLocation;
        }
        return true;
      case 'svglinktarget':
        if (!SvgLinkTargetSchema.safeParse(value).success) this.error = this.syntax('Invalid SVG browsing-context target.', valueLocation,
          'Supply a nonempty context such as _top without control characters.');
        else if (qualifier !== undefined) this.warning('Stereotype-qualified svglinktarget has no native link navigation effect; use the global parameter.', location);
        else {
          this.linkOptions.target = value;
          this.map['linkOptions.target'] = valueLocation;
        }
        return true;
      case 'hyperlinkcolor': {
        const text = this.readHyperlinkText(value, valueLocation, 'skin');
        if (!text) return true;
        if (qualifier !== undefined) this.recordQualifiedLinkText(qualifier, text, location, valueLocation);
        else {
          this.linkOptions.color = text.hyperlinkColor;
          this.map['linkOptions.color'] = valueLocation;
          this.recordRoleStyle({ selector: { target: 'element', cascade: 'source-order' }, style: { text } }, location, valueLocation);
          this.recordAnnotationText('root', text, location, valueLocation);
        }
        return true;
      }
      case 'hyperlinkunderline': {
        const word = value.toLowerCase();
        const width = word === 'true' || word === 'false' ? word === 'true'
          : /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : undefined;
        const checked = HyperlinkUnderlineSchema.safeParse(width);
        if (!checked.success) this.error = {
          ...this.syntax('This hyperlink underline value is not implemented.', valueLocation, 'Use true, false or a width from 0 through 20.'),
          code: 'text-unsupported',
        };
        else if (qualifier !== undefined)
          this.recordQualifiedLinkText(qualifier, { hyperlinkUnderline: checked.data }, location, valueLocation);
        else {
          this.linkOptions.underline = checked.data;
          this.map['linkOptions.underline'] = valueLocation;
          // A later global skin parameter takes the ordinary CSS width
          // slots encountered so far. Their selectors and dash declarations
          // retain their source order. Qualified CSS keeps its own width.
          // PlantUML “Using Hyperlinks”, https://plantuml.com/link
          for (const [index, rule] of this.rules.entries()) {
            if (('stereotype' in rule.selector && rule.selector.stereotype !== undefined) ||
                !('text' in rule.style) || rule.style.text?.hyperlinkUnderline === undefined) continue;
            rule.style.text = { ...rule.style.text, hyperlinkUnderline: checked.data };
            this.map[`styleRules.${index}.style.text.hyperlinkUnderline`] = valueLocation;
          }
        }
        return true;
      }
      default: return false;
    }
  }

  /** PlantUML “Skinparam”, stereotypes in parameter names. The original
   * qualifier remains a source caption selector. Apply it case-insensitively
   * in the usual qualified cascade without changing global link settings.
   * https://plantuml.com/skinparam */
  private recordQualifiedLinkText(
    qualifier: string, text: TextStyle, location: SourceLocation, valueLocation: SourceLocation,
  ): void {
    this.recordRoleStyle({
      selector: {
        target: 'element', cascade: 'source-order', stereotype: qualifier.trim() || qualifier,
        stereotypeCase: 'insensitive', stereotypePriority: 'first',
      },
      style: { text },
    }, location, valueLocation);
  }

  private assignLegacyPageProperty(key: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, qualified: boolean): boolean {
    if (key === 'circlebackgroundcolor') {
      // PlantUML MIT 1.2026.8 accepts this skin parameter without
      // affecting a Class circle, even with an endpoint qualifier.
      // https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
      this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
      return true;
    }
    if (key.endsWith('tabsize')) {
      this.assignCaptionTabSize(value, location, valueLocation, qualified || key !== 'tabsize');
      return true;
    }
    if (key.startsWith('box') && key !== 'boxpadding') {
      this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location,
        'Use a CSS box selector to set the participant box paint or caption.');
      return true;
    }
    if (key === 'sequenceboxpadding') {
      this.warning('SequenceBoxPadding has no native effect.', location, 'Use unqualified skinparam BoxPadding.');
      return true;
    }
    if (key === 'boxpadding') {
      if (qualified) {
        this.warning('Qualified BoxPadding has no native effect.', valueLocation, 'Use unqualified skinparam BoxPadding.');
        return true;
      }
      const numeric = /^\d+(?:\.\d+)?$/.test(value) ? Number(value) : undefined;
      if (numeric !== undefined && numeric > 2147483647) {
        this.error = { ...this.syntax('BoxPadding exceeds the supported logical-distance range.', valueLocation,
          'Use an unsigned scalar through 2147483647.'), code: 'text-unsupported' };
        return true;
      }
      if (numeric === undefined) this.warning('BoxPadding uses the native zero fallback for this spelling.', valueLocation,
        'Use an unsigned scalar such as 10 or 2.5.');
      this.boxPadding = { value: numeric ?? 0, at: valueLocation };
      return true;
    }
    if (key === 'fixcirclelabeloverlapping') {
      if (qualified) this.warning('Qualified fixCircleLabelOverlapping has no native effect.', location,
        'Use the global property or canonical layoutOptions.balanceInterfaceLabels.');
      else this.interfaceLabelBalance.push({ raw: value, at: valueLocation });
      return true;
    }
    if (key === 'statediagramedgelabelstyle') {
      this.assignStateCaptionPlacement(value, valueLocation, qualified);
      return true;
    }
    if (key === 'sequenceparticipant') {
      this.assignParticipantUnderline(value, valueLocation, qualified);
      return true;
    }
    if (key.endsWith('genericdisplay')) {
      this.assignGenericDisplay(value, valueLocation, key !== 'genericdisplay' || qualified);
      return true;
    }
    if (key.endsWith('linetype')) {
      this.assignEdgeRouting(key, value, location, valueLocation, qualified);
      return true;
    }
    if (key.endsWith('groupinheritance')) {
      this.assignInheritanceGrouping(key, value, location, valueLocation, qualified);
      return true;
    }
    if (key.endsWith('monochrome')) {
      if (key !== 'monochrome' || qualified) {
        this.warning('Qualified monochrome has no native paint effect.', location,
          'Use the global skinparam monochrome true, reverse or false.');
        return true;
      }
      // PlantUML Skinparam “Black and White” and “Reverse colors”. The
      // last unqualified value applies to the whole sheet. The native
      // values are case-sensitive even when the property name is folded.
      // https://plantuml.com/skinparam#black-and-white
      this.colorMode = value === 'true' ? 'monochrome' : value === 'reverse' ? 'reverse' : 'color';
      this.map.colorMode = valueLocation;
      if (value !== 'true' && value !== 'reverse' && value !== 'false')
        this.warning('This monochrome value uses the native ordinary-color fallback.', valueLocation,
          'Use true, reverse or false with the documented lowercase spelling.');
      return true;
    }
    if (key.endsWith('handwritten')) {
      this.assignLegacyHandwritten(key, location, qualified);
      return true;
    }
    if (key.endsWith('defaultmonospacedfontname')) {
      this.assignLegacyMonospacedFont(key, value, location, valueLocation, qualified);
      return true;
    }
    if (key === 'defaultfontname') {
      // Legacy DefaultFontName is global, including when its spelling
      // carries an unused stereotype qualifier. See PlantUML Skinparam.
      const font = this.readFontName(value, location);
      if (font !== undefined) this.recordGlobalFont({ font }, location, valueLocation);
    } else if (legacyTextSpacingKey.test(key)) {
      this.assignLegacyTextSpacing(key, value, location, valueLocation, qualified, true);
    } else if (key === 'guillemet') {
      // PlantUML Sequence, “Stereotypes and Spots”. The final global
      // setting applies to all captions, including earlier declarations.
      // https://plantuml.com/sequence-diagram
      if (qualified) {
        this.warning('Stereotype-qualified guillemet has no native effect; use the global property.', location);
      } else {
        const setting = value.toLowerCase();
        this.stereotypeDelimiters = setting === 'false' ? 'angle' : 'guillemet';
        this.map.stereotypeDelimiters = location;
        if (setting !== 'true' && setting !== 'false')
          this.warning('This guillemet value uses the native true fallback. Use true or false explicitly.', location);
      }
    } else if (key === 'backgroundcolor') {
      // A qualified background still validates its token. The sheet has no
      // stereotype to match, so only unqualified paint enters its cascade.
      const parsed = this.parseBackground(value, true, valueLocation);
      if (parsed && !qualified)
        this.recordBackground(parsed.paint, parsed.stopOffsets, location, valueLocation);
    } else {
      return this.border.readGlobalProperty(key, value, valueLocation, qualified);
    }
    return true;
  }

  /** PlantUML 1.2026.8 sends the legacy parameter to a migration
   * notice. The active handwritten option is a preprocessing effect.
   * https://plantuml.com/handwritten */
  private assignLegacyHandwritten(key: string, at: SourceLocation, qualified: boolean): void {
    const hint = 'Use !option handwritten true or false.';
    if (key !== 'handwritten') {
      this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, at);
    } else if (qualified) {
      this.warning('Qualified handwritten skin parameters have no native effect.', at, hint);
    } else {
      this.recordSourceNotice("Please use '!option handwritten true' to enable handwritten", at);
      this.warning('The legacy handwritten skin parameter displays a native migration notice instead of setting drawing style.', at, hint);
    }
  }

  /** PlantUML Skinparam “Nested”, Style Evolution “Available properties”,
   * and original PlantUML MIT 1.2026.8 observations. Direct legacy forms
   * produce migration notices. A block can still set the global text
   * inset, and a later value can replace it without moving the notice.
   * CSS shape padding and Sequence box spacing use separate properties.
   * https://plantuml.com/skinparam
   * https://plantuml.com/style-evolution */
  private assignLegacyTextSpacing(key: string, value: string, location: SourceLocation,
    at: SourceLocation, qualified: boolean, direct: boolean): void {
    if (direct && !qualified) {
      if (key === 'padding') this.recordSourceNotice('Please use CSS style instead of skinparam padding', location);
      if (key === 'participantpadding') this.recordSourceNotice('Please use CSS style instead of skinparam ParticipantPadding', location);
    }
    if (key !== 'padding' || qualified) {
      this.warning(`Skinparam ${key} has no native box-spacing effect in this scope.`, at,
        'Use CSS Padding or Margin on an active role.');
      return;
    }
    const distance = /^[0-9]+(?:\.[0-9]+)?$/.test(value) ? Number(value) : undefined;
    if (distance !== undefined && distance > 2147483647) {
      this.error = { ...this.syntax('Legacy text padding exceeds the supported logical-distance range.', at,
        'Use a nonnegative scalar decimal at most 2147483647.'), code: 'text-unsupported' };
      return;
    }
    if (distance === undefined) this.warning('Legacy Padding uses the native zero fallback for this value.', at,
      'Use an unsigned scalar such as 20 or 2.5; signs, units, quotes, exponent notation and incomplete decimals fall back to zero.');
    this.legacyTextPadding = { value: distance ?? 0, at };
  }

  recordSourceNotice(text: string, at: SourceLocation): void {
    if (!this.sourceNoticeRows.has(text)) this.sourceNoticeRows.set(text, at);
  }

  /** PlantUML Skinparam “Nested” and “Font color, name and size”,
   * and Creole “Emphasized text”. The 1.2026.8 global preference lowers
   * to typography parts in source order. Expanding it here keeps the
   * ordinary font, explicit font spans and fenced code independent.
   * https://plantuml.com/skinparam
   * https://plantuml.com/creole */
  private assignLegacyMonospacedFont(key: string, value: string, location: SourceLocation,
    at: SourceLocation, qualified: boolean): void {
    if (key !== 'defaultmonospacedfontname') {
      this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
      return;
    }
    if (qualified) {
      this.warning('Qualified defaultMonospacedFontName has no native effect.', at,
        'Use the unqualified global setting; canonical TextStyle.monospacedFont can select individual text parts.');
      return;
    }
    const empty = value.trim() === '""';
    const font = empty ? 'diagram' : this.readFontName(value, at);
    if (font === undefined) return;
    if (empty) this.diagnostics.push(withSourceContext({
      severity: 'warning', code: 'font-fallback', path: '$', location: at,
      message: 'The empty monospaced font name uses the bundled diagram font.',
      hint: 'Choose diagram, monospace or a registered snapshot family.',
    }, this.lines));
    this.recordGlobalFont({ monospacedFont: font }, location, at);
  }

  private recordGlobalFont(text: Pick<TextStyle, 'font' | 'monospacedFont'>, location: SourceLocation,
    at: SourceLocation): void {
    this.recordGraphText(globalFontTextParts.map(target => ({
      selector: { target, cascade: 'source-order' }, style: { text },
    } as StyleRule)), location, at);
  }

  /** PlantUML “Newline” describes the source tab control. The legacy
   * tabSize setting in 1.2026.8 keeps one through six columns. Boxed
   * classifier rows and Timing track names read it independently of
   * the diagram's other captions. The last global integer owns overflow.
   * https://plantuml.com/newline */
  private assignCaptionTabSize(raw: string, origin: SourceLocation, at: SourceLocation, qualified: boolean): void {
    if (qualified) {
      this.warning('Qualified or role-specific tabSize has no native effect.', at,
        'Use unqualified skinparam tabSize for classifier/timing text, or canonical text.tabSize for any part.');
      return;
    }
    const numeric = /^\d+$/.test(raw) ? Number(raw) : undefined;
    const overflow = numeric !== undefined && numeric > 2147483647;
    const tabSize = numeric !== undefined && numeric >= 1 && numeric <= 6 ? numeric : 8;
    this.captionTabSize = { overflow, at };
    if (tabSize === 8 && !overflow) this.warning('This tabSize value uses the native eight-column fallback.', at,
      'Use an unsigned integer from 1 through 6, or 8 for the default. Other values retain eight-column stops.');
    for (const kind of ['class', 'association-class', 'interface', 'enumeration', 'datatype', 'stereotype', 'metaclass']) {
      for (const target of ['node-header', 'node-member'] as const) this.recordRoleStyle({
        selector: { target, kind, notation: 'classifier-box', cascade: 'source-order' }, style: { text: { tabSize } },
      }, origin, at);
    }
    this.recordRoleStyle({ selector: { target: 'track', diagram: 'timing', cascade: 'source-order' },
      style: { text: { tabSize } } }, origin, at);
  }

  private assignStateCaptionPlacement(value: string, at: SourceLocation, qualified: boolean): void {
    if (qualified) {
      this.warning('Qualified stateDiagramEdgeLabelStyle has no native effect.', at,
        'Use the unqualified property or put -[node]-> on a State transition.');
      return;
    }
    const setting = value.toLowerCase();
    this.stateCaptionPlacement = { inline: setting === 'node', at };
    if (setting !== 'node' && setting !== 'none') this.warning('This stateDiagramEdgeLabelStyle value selects adjacent captions.', at,
      'Use node for inline captions or none for adjacent captions.');
  }

  /** PlantUML Class, “Use generics”. The final global skin parameter
   * chooses the presentation for every earlier classifier as well.
   * https://plantuml.com/class-diagram */
  private assignGenericDisplay(value: string, at: SourceLocation, qualified: boolean): void {
    const hint = 'Use unqualified skinparam genericDisplay old or new.';
    if (qualified) {
      this.warning('Qualified GenericDisplay has no native effect.', at, hint);
      return;
    }
    const setting = value.toLowerCase();
    this.genericDisplay = { value: setting === 'old' ? 'inline' : 'box', at };
    if (setting !== 'old' && setting !== 'new')
      this.warning('This GenericDisplay value selects the native boxed fallback.', at, 'Use old or new without quotes or extra words.');
  }

  private assignPackageStyle(raw: string, at: SourceLocation, qualifier?: string): void {
    if (qualifier !== undefined) {
      this.warning('Stereotype-qualified PackageStyle has no native effect.', at,
        'Use the unqualified property or canonical style.packageStyle on a Package.');
      return;
    }
    const normalized = raw.toLowerCase();
    const value = packageStyles.find(style => style === normalized) ?? suppressedPackageStencil(normalized);
    if (!value) this.warning(`PackageStyle ${raw.slice(0, 80)} uses the native Package fallback.`, at,
      'Use package, node, rectangle, folder, frame, cloud, database or card.');
    this.packageStyleSettings.push({ value: value ?? 'package', at });
  }

  /** PlantUML Class, “Packages style”. Version 1.2026.8 takes the
   * diagram-wide PackageStyle from before the first multiline structural
   * scope. Inline empty scopes and inferred namespaces do not capture it.
   * https://plantuml.com/class-diagram
   * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
  capturePackageStyle(scope: SourceLocation): void {
    this.packageStyleScopeLine = Math.min(this.packageStyleScopeLine, scope.line);
  }

  private finishPackageStyles(nodes: readonly DiagramNode[]): void {
    if (!this.packageStyleSettings.length) return;
    const any = nodes.some(node => node.kind === 'package');
    let selected: SourcePackageStyle | undefined;
    for (const rule of this.packageStyleSettings) {
      if (any && rule.at.line < this.packageStyleScopeLine) selected = rule;
      else this.warning(any ? 'PackageStyle after the first multiline structural scope has no native effect.'
        : 'PackageStyle has no package view in this diagram.', rule.at,
      'Place skinparam packageStyle before the first multiline structural scope.');
    }
    if (!selected) return;
    const { value, at } = selected;
    const visible = packageStyles.find(style => style === value);
    if (!visible) this.hiddenPackageStyle = selected;
    for (const [index, node] of nodes.entries()) {
      if (node.kind !== 'package') continue;
      node.style = visible ? { ...node.style, packageStyle: visible } : { ...node.style, packageFrame: false };
      const field = visible ? 'packageStyle' : 'packageFrame';
      this.map[`nodes.${index}.style.${field}`] = at;
    }
  }

  private warnPackageTitleAlignment(at: SourceLocation): void {
    this.warning('PackageTitleAlignment has no native Package caption effect.', at,
      'Use canonical headerTextStyle.alignment for measured headings.');
  }

  /** PlantUML v1.2026.8 omits the frame for three skin values. The
   * native renderer can fail on an empty or directly referenced owner.
   * Keep those semantic owners and flag the native drawing boundary.
   * https://plantuml.com/class-diagram
   * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
  packageFrameWarnings(nodes: readonly DiagramNode[], edges: readonly DiagramEdge[]): Diagnostic[] {
    const setting = this.hiddenPackageStyle;
    if (!setting) return [];
    const parents = new Set(nodes.map(node => node.parent));
    const references = new Set(edges.flatMap(edge => [edge.from, edge.to]));
    for (const node of nodes) if (node.attachment && 'of' in node.attachment) references.add(node.attachment.of);
    return nodes.flatMap((node, index) => {
      if (node.kind !== 'package' || node.style?.packageFrame !== false ||
        ((parents.has(node.id) || node.ports?.length) && !references.has(node.id))) return [];
      return [withSourceContext({ severity: 'warning', code: 'text-native-render-failure',
        path: `nodes.${index}.style.packageFrame`, location: setting.at,
        message: `Native PackageStyle ${setting.value} fails to render this empty or referenced Package.`,
        hint: 'Use a visible Package stencil or keep the hidden owner and its virtual reception.' }, this.lines)];
    });
  }

  /** PlantUML Sequence and Use Case, “Change Actor style”. The
   * unqualified skin parameter selects the diagram-wide glyph. The
   * source value stays located even when it falls back to Stickman.
   * https://plantuml.com/sequence-diagram
   * https://plantuml.com/use-case-diagram */
  private assignActorStyle(raw: string, origin: SourceLocation, valueAt: SourceLocation, qualifier?: string): void {
    if (qualifier !== undefined) {
      this.warning('Stereotype-qualified ActorStyle has no native effect. Use the unqualified property.', valueAt);
      return;
    }
    const value = raw.toLowerCase();
    const selected = actorStyles.find(variant => variant === value);
    if (!selected) this.warning('This ActorStyle value selects the native Stickman fallback.', valueAt,
      'Use stickman, awesome or hollow.');
    const path = this.recordRule({ selector: { target: 'element', cascade: 'source-order' },
      style: { actorStyle: selected ?? 'stickman' } }, origin);
    this.map[path + '.style.actorStyle'] = valueAt;
  }

  private assignInheritanceGrouping(key: string, value: string, location: SourceLocation, at: SourceLocation, qualified: boolean): void {
    if (key !== 'groupinheritance')
      this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
    else if (qualified)
      this.warning('Stereotype-qualified groupInheritance has no native layout effect.', location);
    else this.inheritanceGrouping.add(value, at);
  }

  private assignEdgeRouting(key: string, value: string, location: SourceLocation, at: SourceLocation, qualified: boolean): void {
    if (key !== 'linetype')
      this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
    else if (qualified)
      this.warning('Stereotype-qualified linetype has no native layout effect. Use the global property.', location);
    else this.edgeRouting.add(value, at);
  }

  /** PlantUML Sequence, “Skinparam”, demonstrates sequenceParticipant
   * underline. The final global declaration controls captions throughout
   * the Interaction. A qualifier has no effect and cannot reset it.
   * https://plantuml.com/sequence-diagram#skinparam */
  private assignParticipantUnderline(value: string, at: SourceLocation, qualified: boolean): void {
    if (qualified) {
      this.warning('Qualified sequenceParticipant has no native underline effect.', at,
        'Use the global skinparam sequenceParticipant underline.');
      return;
    }
    const enabled = /^underline$/i.test(value);
    this.participantUnderline = { enabled, location: at };
    if (!enabled) this.warning('This sequenceParticipant value disables global header underlining.', at,
      'Use the unquoted value underline to enable the decoration.');
  }

  /** PlantUML “Skinparam”, Changing colors and fonts. Route legacy
   * metadata fields to the same canonical rules as compact CSS.
   * https://plantuml.com/skinparam */
  private readFlatAnnotationProperty(match: RegExpExecArray, length: number, location: SourceLocation): void {
    const role = match[1]!.toLowerCase() as AnnotationRole;
    const key = match[2]!.toLowerCase(), stereotype = match[3]?.trim(), value = match[4];
    const valueLocation = { ...location, column: location.column + (match.indices?.[4]?.[0] ?? length) };
    if (!value) {
      this.error = key === 'fontname' ? this.missingFont(location) : this.syntax('A skinparam property needs a value.', valueLocation);
      return;
    }
    this.assignLegacyAnnotationProperty(role, key, value, location, valueLocation, stereotype);
  }

  private assignStateNodeTypography(key: string, value: string, origin: SourceLocation, at: SourceLocation, qualifier?: string): boolean {
    if (!fontProperty(key)) return false;
    const typography = this.readTypography(key, value, origin, true);
    if (!typography) return true;
    const stereotype = qualifier?.trim();
    const roles = ['node-header', 'node-stereotype', 'node-member'] as const;
    for (const kind of ['state', 'entry-point', 'exit-point']) for (const target of roles)
      this.recordRoleStyle({ selector: { target, kind, cascade: 'source-order',
        ...(stereotype && { stereotype, stereotypeCase: 'insensitive' }) }, style: { text: typography.text } }, origin, at);
    return true;
  }

  private assignLegacyGraphFont(key: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, stereotype?: string, arrowFamilies?: readonly DiagramType[]): boolean {
    if (!isGraphFontProperty(key)) return false;
    if (isIgnoredArrowFont(key)) {
      this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
      return true;
    }
    const font = this.readFontName(value, location);
    if (font !== undefined) {
      this.recordGraphText(graphSkinFontRules(key, font, stereotype?.trim() || stereotype, arrowFamilies), location, valueLocation);
    }
    return true;
  }

  /** PlantUML State, “Edge Label Style”, and Skinparam, “Font color,
   * name and size”. The node caption consumes the legacy arrow font
   * even when a later DefaultFont declaration supplies adjacent text.
   * Lower that precedence into the canonical placement selectors.
   * https://plantuml.com/state-diagram
   * https://plantuml.com/skinparam */
  private assignStateCaptionFont(key: string, value: string, origin: SourceLocation, at: SourceLocation, qualifier?: string): boolean {
    const match = this.options.state && stateCaptionFontKey.exec(key);
    if (!match) return false;
    const field = match[2] as FontProperty;
    const isDefault = match[1] === 'default';
    if (isDefault && field === 'fontsize') {
      // The State body, notes and adjacent arrows use the structural
      // size rules. A legacy ArrowFontSize still has placement priority
      // on an inline caption node. Metadata inherits face and color only.
      this.assignDefaultSize(value, origin, at, qualifier);
      return true;
    }
    if (isDefault && field === 'fontstyle') {
      const words = value.toLowerCase().split(/\s+/);
      this.stateCaptionDefaultStyle = { text: { bold: words.includes('bold'), italic: words.includes('italic') }, at, origin };
      return true;
    }
    const parsed = this.readTypography(field, value, origin, true);
    if (!parsed) return true;
    const { text, overflow } = parsed;
    const rules: StyleRule[] = [];
    if (isDefault) {
      rules.push(...graphDefaultTextRules(text));
      this.recordGraphText(rules, origin, at);
      rules.push(...this.recordAnnotationText('root', text, origin, at));
    } else {
      const stereotype = qualifier?.trim();
      const scope = { target: 'edge' as const, diagram: 'state' as const,
        ...(stereotype && { stereotype, stereotypeCase: 'insensitive' as const }) };
      rules.push(
        this.recordRoleStyle({ selector: { ...scope, labelPlacement: 'adjacent', cascade: 'source-order' }, style: { text } }, origin, at),
        this.recordRoleStyle({ selector: { ...scope, labelPlacement: 'node', cascade: 'specificity' }, style: { text } }, origin, at),
      );
    }
    if (overflow) this.overflowingFontSizes.set(origin, rules);
    return true;
  }

  /** PlantUML Skinparam “Examples” shows ArrowFontName in the Component
   * block. The companion ComponentStyle reader retains its own ordering.
   * https://plantuml.com/skinparam */
  readComponentArrowFont(statement: string, location: SourceLocation, stereotype?: string): boolean {
    const property = legacyProperty.exec(statement);
    if (property?.[1]?.toLowerCase() !== 'arrowfontname') return false;
    const valueLocation = { ...location, column: location.column + property.indices![3]![0] };
    return this.assignLegacyGraphFont('arrowfontname', property[3]!, location, valueLocation,
      stereotype ?? property[2], ['component', 'deployment']);
  }

  private recordGraphText(rules: readonly StyleRule[], location: SourceLocation, valueLocation: SourceLocation): void {
    for (const rule of rules) {
      const path = this.recordRule(rule, location);
      this.map[`${path}.style.text`] = valueLocation;
      if ('text' in rule.style && rule.style.text) for (const field of Object.keys(rule.style.text))
        this.map[`${path}.style.text.${field}`] = valueLocation;
    }
  }

  private assignLegacyAnnotationProperty(role: AnnotationRole, key: string, value: string,
    location: SourceLocation, valueLocation: SourceLocation, stereotype?: string): void {
    if (fontProperty(key))
      this.assignAnnotationTypography(role, key, value, location, valueLocation, { skin: true, stereotype });
    else this.assignLegacyFrame(role, key, value, location, valueLocation, stereotype);
  }

  private assignLegacyFrame(role: AnnotationRole, key: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, stereotype?: string): void {
    if ((role !== 'title' && role !== 'legend') || (key !== 'backgroundcolor' && key !== 'bordercolor' && key !== 'borderthickness')) {
      this.warning('This skinparam has no native annotation paint effect. Use a CSS annotation frame role.', location);
      return;
    }
    const scope = stereotype === undefined ? {} : { stereotype };
    if (key === 'backgroundcolor' && value.startsWith('<<')) {
      this.warning('A detached skinparam qualifier uses the native white background fallback.', location);
      this.recordFrame(role, { background: '#ffffff' }, location, valueLocation, scope);
      return;
    }
    const parsed = this.parseFramePaint(key, value, location);
    if (parsed) this.recordFrame(role, parsed.style, location, valueLocation, scope, parsed.stopOffsets);
  }

  /** PlantUML “Use styles with CSS”, Current Working Model, uses inline
   * style encloses and nested diagram scopes. Retain its source order.
   * https://plantuml.com/style-evolution */
  readBlock(start: number, location: SourceLocation): number | undefined {
    const opening = this.lines[start]!.trim();
    if (lockedSkinBlock.test(opening)) {
      this.error = this.syntax('skinparamlocked accepts a single property, not a block.', location, 'Use a normal skinparam block, or one locked property per row.');
      return start;
    }
    if (skinBlockHead.test(opening)) return this.readLegacySkinBlock(start, opening, location);
    if (!styleOpen.test(opening)) {
      const end = this.border.readBlock(start, location);
      this.error = this.border.error;
      return end;
    }
    if (opening.toLowerCase() !== '<style>') {
      this.error = this.syntax('<style> must open on its own line.', location, 'Put the first selector on the next line.');
      return start;
    }
    let end = start + 1;
    while (end < this.lines.length && !styleClose.test(this.lines[end]!.trim())) end++;
    if (end === this.lines.length) {
      this.error = this.syntax('Unclosed <style> block.', location, 'Add </style> on its own line.');
      return start;
    }
    const scopes: (string | null)[] = [];
    const variables = new Map<string, string>();
    const firstRule = this.rules.length;
    let pendingMedia: SourceLocation | undefined;
    let dark = false;
    for (let index = start + 1; index < end && !this.error; index++) {
      const line = this.lines[index]!;
      if (line.trimStart().startsWith("'") || !line.trim()) continue;
      for (const part of line.matchAll(/([^{};]*)([{};]|$)/g)) {
        const raw = part[1]!, token = raw.trim(), boundary = part[2];
        const origin = { line: index + 1, column: part.index + raw.length - raw.trimStart().length + 1 };
        if (!token && !boundary) continue;
        if (pendingMedia || mediaStart.test(token)) {
          const header = pendingMedia ?? origin;
          if (!pendingMedia && !darkMedia.test(token)) {
            this.error = { ...this.syntax('This media query is recognized but not supported.', origin, darkMediaHint),
              code: 'text-unsupported' };
            break;
          }
          if (!pendingMedia && !boundary) {
            pendingMedia = header;
            continue;
          }
          if (boundary !== '{' || (pendingMedia && token)) {
            this.error = this.syntax('A media query needs an opening block.', header, darkMediaHint);
            break;
          }
          if (scopes.length >= 128) {
            this.error = this.syntax('Malformed style selector or too many nested blocks.', origin);
            break;
          }
          // Media Queries Level 5 §12.5 supplies prefers-color-scheme.
          // PlantUML starts its dark phase for the rest of this style
          // element. The braces preserve the enclosing role selectors.
          // https://www.w3.org/TR/mediaqueries-5/#prefers-color-scheme
          // https://plantuml.com/style-evolution
          // https://github.com/plantuml/plantuml/discussions/882
          pendingMedia = undefined;
          dark = true;
          scopes.push(null);
          continue;
        }
        if (boundary === '{') {
          if (!token || scopes.length >= 128) {
            this.error = this.syntax('Malformed style selector or too many nested blocks.', origin);
            break;
          }
          if (/^(?:root|element|class|object|arrow|[a-z]+diagram)\s+\.?[a-z][\w-]*$/i.test(token)) {
            this.error = this.syntax('Use nested selector blocks for a scoped style.', origin, 'Place each selector inside its own braces.');
            break;
          }
          scopes.push(token);
          continue;
        }
        if (token) {
          const selectors = scopes.filter((selector): selector is string => selector !== null);
          const variable = customStyleProperty.exec(token);
          // PlantUML Style Evolution. A variable applies immediately
          // within this style element. Keep its case and expand a single
          // complete reference before the property-specific reader.
          // The native style reader does not run the CSS cascade on vars.
          // https://plantuml.com/style-evolution
          if (variable) {
            if (!selectors.length) this.error = this.syntax('Style variables belong inside a selector block.', origin,
              'Write root { --accent: #abcdef }.');
            else variables.set(variable[1]!, variable[2]!.trim());
            if (variables.size > 4000) this.error = this.syntax('Style variables exceed the 4000-entry budget.', origin,
              'Reduce variables in this style element.');
          } else {
            const property = styleProperty.exec(token);
            const declaration = property && (!dark || darkColorProperties.has(property[1]!.toLowerCase()))
              ? this.expandStyleVariable(token, property, variables, { ...origin, column: part.index + 1 }) : token;
            if (dark) this.darkProperty(declaration, origin, selectors, part.index + 1, start);
            else this.property(declaration, origin, selectors, part.index + 1, start);
          }
        }
        if (this.error) break;
        if (boundary === '}' && scopes.pop() === undefined) {
          this.error = this.syntax('A style block closes without an open selector.', origin);
          break;
        }
      }
    }
    if (!this.error && pendingMedia)
      this.error = this.syntax('A media query needs an opening block.', pendingMedia, darkMediaHint);
    else if (!this.error && scopes.length)
      this.error = this.syntax('Unclosed style selector block.', dark ? location : { line: end + 1, column: 1 },
        'Close each selector with } before </style>.');
    else if (!this.error && this.lines[end]!.trim().toLowerCase() !== '</style>')
      this.error = this.syntax('</style> must close on its own line.', { line: end + 1, column: 1 });
    if (dark && !this.error) this.pairMediaColors(firstRule);
    return end;
  }

  private expandStyleVariable(token: string, property: RegExpExecArray, variables: ReadonlyMap<string, string>,
    location: SourceLocation): string {
    const original = property[2]!;
    if (!/var\(/i.test(original)) return token;
    const reference = styleVariable.exec(original);
    let value = reference ? variables.get(reference[1]!)?.replaceAll('"', '') ?? original : original;
    if (/var\(/i.test(value)) {
      const field = property[1]!;
      if (/color$/i.test(field)) {
        value = '#ffffff';
        this.warning('This unresolved or composite style variable selects the native white color fallback.', location,
          'Define a case-sensitive literal variable before use in this style element. Native variables expand once.');
      }
      if (/^(?:line|border)?thickness$/i.test(field)) {
        value = value.replace(/[^0-9.]/g, '') || '1';
        this.warning('An unresolved thickness variable uses its numeric digits, or the native width-one fallback.', location,
          'Define a literal numeric variable before use.');
      }
    }
    return token.slice(0, property.indices![2]![0]) + value;
  }

  /** PlantUML “Skinparam command” permits a named property block.
   * Each field keeps its own position. A block qualifier owns the
   * declarations inside it, even when a field carries another label.
   * https://plantuml.com/skinparam */
  private readLegacySkinBlock(start: number, opening: string, location: SourceLocation): number {
    const match = skinBlock.exec(opening);
    if (!match) {
      this.error = this.syntax('A skinparam block opens and closes on separate lines.', location);
      return start;
    }
    const name = match[1]?.toLowerCase() ?? '';
    const role = annotationRole(name) ? name : undefined;
    const groups = [{ prefix: role ? '' : name, stereotype: match[2] }];
    for (let index = start + 1; index < this.lines.length; index++) {
      const raw = this.lines[index]!, entry = raw.trim();
      if (entry === '}') {
        groups.pop();
        if (!groups.length) return index;
        continue;
      }
      if (!entry || entry.startsWith("'")) continue;
      const origin = { line: index + 1, column: raw.length - raw.trimStart().length + 1 };
      const group = groups.at(-1)!;
      const nested = !role && (svgSubgroup.exec(entry) ?? graphSkinSubgroup.exec(entry));
      if (nested) {
        const prefix = group.prefix + nested[1]!.toLowerCase();
        if (legacyNestedSkinScope.test(prefix) ||
          [...svgSkinNames, ...linkSkinNames].some(key => key.startsWith(prefix))) {
          groups.push({ prefix, stereotype: group.stereotype ?? nested[2] });
          continue;
        }
      }
      const property = legacyProperty.exec(entry);
      if (!property) {
        this.error = this.syntax('Malformed skinparam block property or stereotype qualifier.', origin);
        return index;
      }
      const key = group.prefix + property[1]!.toLowerCase(), value = property[3]!;
      const at = { ...origin, column: origin.column + property.indices![3]![0] };
      if (!role && legacyCaptionFontKey.test(key)) {
        this.assignLegacyCaptionFont(key, value, origin, at, group.stereotype ?? property[2]);
      } else if (!role && key === 'defaultfontsize' && (this.options.workflowMargin || this.options.classicActivity || this.options.graphFontSize || this.options.sequence || this.options.timing)) {
        this.assignDefaultSize(value, origin, at, group.stereotype ?? property[2]);
      } else if (!role && this.options.graphFontSize === 'class' && legacyClassSizeKey.test(key)) {
        this.assignClassRoleSize(key, value, origin, at, group.stereotype ?? property[2]);
      } else if (!role && key.endsWith('handwritten')) {
        this.assignLegacyHandwritten(key, origin, Boolean(group.stereotype || property[2]));
      } else if (!role && legacyTextSpacingKey.test(key)) {
        this.assignLegacyTextSpacing(key, value, origin, at, Boolean(group.stereotype || property[2]), false);
      } else if (!role && key.endsWith('defaultmonospacedfontname')) {
        this.assignLegacyMonospacedFont(key, value, origin, at, Boolean(group.stereotype || property[2]));
      } else if (key.endsWith('tabsize')) {
        this.assignCaptionTabSize(value, origin, at, Boolean(role || group.stereotype || property[2] || key !== 'tabsize'));
      } else if (!role && legacyVisibilityKey.test(key)) {
        this.assignLegacyVisibility(key, value, at, group.stereotype ?? property[2]);
      } else if (!role && property[1]!.toLowerCase() === 'minclasswidth') {
        this.assignMinimumWidth(value,at,group.stereotype ?? property[2],Boolean(group.prefix));
      } else if (!role && key === 'statediagramedgelabelstyle') {
        this.assignStateCaptionPlacement(value, at, Boolean(group.stereotype || property[2]));
      } else if (!role && key === 'fixcirclelabeloverlapping') {
        this.assignLegacyPageProperty(key, value, origin, at, Boolean(group.stereotype || property[2]));
      } else if (!role && property[1]!.toLowerCase() === 'linetype') {
        this.assignEdgeRouting(key, value, origin, at, Boolean(group.stereotype || property[2]));
      } else if (!role && property[1]!.toLowerCase() === 'groupinheritance') {
        this.assignInheritanceGrouping(key, value, origin, at, Boolean(group.stereotype || property[2]));
      } else if (property[1]!.toLowerCase() === 'genericdisplay') {
        this.assignGenericDisplay(value, at, Boolean(name || group.prefix || group.stereotype || property[2]));
      } else if (!role && property[1]!.toLowerCase() === 'sameclasswidth') {
        this.uniformWidth.add(value,at,Boolean(group.prefix || group.stereotype || property[2]));
      } else if (!role && isConditionViewParameter(key)) {
        this.conditionViewSettings.push({ key, value, location: at, qualified: (group.stereotype ?? property[2]) !== undefined });
      } else if (!role && key.startsWith('statefont') && this.assignStateNodeTypography(
        key.slice('state'.length), value, origin, at, group.stereotype ?? property[2])) {
      } else if (!role && key === 'packagetitlealignment') {
        this.warnPackageTitleAlignment(at);
      } else if (!role && key === 'packagestyle') {
        this.assignPackageStyle(value, at, group.stereotype ?? property[2]);
      } else if (!role && key === 'actorstyle') {
        this.assignActorStyle(value, origin, at, group.stereotype ?? property[2]);
      } else if (!role && key === 'activitybarcolor') {
        this.assignActivityBarPaint(value, origin, group.stereotype ?? property[2]);
      } else if (!role && terminalPaintKey.test(key)) {
        this.assignTerminalPaint(key, value, origin, at, group.stereotype ?? property[2]);
      } else if (!role && key === 'activityshape') {
        this.assignClassicActivityShape(value, at, group.stereotype ?? property[2]);
      } else if (!role && isSwimlaneSizing(key)) {
        this.swimlaneSizing.push({ key, value, at, qualified: (group.stereotype ?? property[2]) !== undefined });
      } else if (!role && isGraphSpacing(key)) {
        this.graphSpacing.add(key, value, at, (group.stereotype ?? property[2]) !== undefined);
      } else if (!role && key === 'sequenceparticipant') {
        this.assignParticipantUnderline(value, at, (group.stereotype ?? property[2]) !== undefined);
      } else if (responseCaptionKey.test(key)) {
        this.assignResponseCaption(value, origin, true);
      } else if (key === 'sequencemessagealign') {
        this.assignMessageAlignment(value, at, 'legacy', (group.stereotype ?? property[2]) !== undefined);
      } else if (arrowWidthKey.test(key)) {
        this.assignLegacyArrowWidth(key, value, at, (group.stereotype ?? property[2]) !== undefined);
      } else if (!role && key === 'arrowheadcolor') {
        this.assignArrowHead(value, at, {}, (group.stereotype ?? property[2]) !== undefined);
      } else if (!role && legacyArrowColorKey.test(key)) {
        this.assignLegacyArrowColor(key, value, origin, group.stereotype ?? property[2]);
      } else if (role) {
        this.assignLegacyAnnotationProperty(role, key, value, origin, at, (match[2] ?? property[2])?.trim());
      } else {
        const qualifier = group.stereotype ?? property[2];
        const useCaseArrow = group.prefix === 'usecase' && key === 'usecasearrowfontname';
        const sequenceScope = group.prefix === 'sequence' && group.stereotype === undefined;
        const participantKey = sequenceScope ? property[1]!.toLowerCase() : key;
        if (!this.assignLegacyParticipantTypography(participantKey, value, origin, at, qualifier, sequenceScope) &&
            !this.assignLegacySequenceStyle(key, value, origin, at, qualifier) &&
            !this.assignStateCaptionFont(key, value, origin, at, qualifier) &&
            !this.assignLegacyGraphFont(useCaseArrow ? 'arrowfontname' : key, value, origin, at, qualifier,
          useCaseArrow ? ['use-case'] : undefined) &&
            !this.assignSvgSkinProperty(key, value, at, qualifier !== undefined) &&
            !this.assignLegacyLinkProperty(key, value, origin, at, qualifier)) {
          const flat = flatAnnotationProperty.exec(entry);
          if (!group.prefix && flat) this.readFlatAnnotationProperty(flat, entry.length, origin);
          else if (group.prefix || !this.assignLegacyPageProperty(key, value, origin, at, Boolean(property[2])))
            this.warning(`Unregistered skinparam ${group.prefix ? key : property[1]} is accepted without an implemented effect.`, origin);
        }
      }
      if (this.error) return index;
    }
    this.error = this.syntax('Unclosed skinparam block.', location, 'Close the skinparam block with } on its own line.');
    return this.lines.length - 1;
  }

  /** PlantUML Class “Defining visibility” uses ClassAttributeIconSize
   * for the document and size zero for text symbols. The final raw value
   * controls both the fallback and the native signed integer limit.
   * https://plantuml.com/class-diagram */
  private assignLegacyVisibility(key: string, raw: string, at: SourceLocation, stereotype?: string): void {
    if (stereotype || key === 'iconiemandatorycolor') {
      this.warning('This visibility icon parameter has no native paint effect.', at,
        'Use an unqualified visibility size or paint property, or a canonical visibility-icon rule.');
      return;
    }
    if (key === 'classattributeiconsize') {
      this.visibilitySize = { raw, at };
      return;
    }
    const [, name, background] = legacyVisibilityColor.exec(key)!;
    const visibility = VisibilitySchema.parse(name);
    this.recordVisibilityPaint(background ? 'backgroundcolor' : 'linecolor', raw, at, visibility);
  }

  private finishVisibilitySize(type: DiagramType): VisibilityIcons | undefined {
    if (!this.visibilitySize) return;
    const { raw, at } = this.visibilitySize;
    if (!graphTypes.includes(type as typeof graphTypes[number])) {
      this.warning('ClassAttributeIconSize has no member icons in this diagram family.', at,
        'Use this parameter with classifier and Object member displays.');
      return;
    }
    const unsigned = /^[0-9]+$/.test(raw);
    const size = unsigned ? Number(raw) : 10;
    if (!Number.isSafeInteger(size) || !VisibilityIconsSchema.shape.size.safeParse(size).success) {
      this.error ??= withSourceContext({ severity: 'error', code: 'text-unsupported', path: 'visibilityIcons.size', location: at,
        message: 'This icon size is admitted by native syntax and exceeds its rendering limit.',
        hint: 'Use an unsigned integer from 0 through 2147483647. Size 0 selects textual visibility symbols.' }, this.lines);
      return;
    }
    if (!unsigned) this.warning('This icon size selects the native default of 10.', at,
      'Use an unsigned ASCII integer. Signed, fractional and other values reset the default.');
    this.map.visibilityIcons = this.map['visibilityIcons.size'] = at;
    return { size };
  }

  /** PlantUML Style Evolution, “Current Working Model”, orders scoped
   * declarations. This paint role accepts the legacy and CSS origins in
   * one cascade, with both scoped and general colors kept in source order.
   * https://plantuml.com/style-evolution */
  private recordVisibilityPaint(field: string, value: string, at: SourceLocation, visibility?: StyleSelector['visibility'], dark = false): void {
    const paint = this.parseFramePaint(field, value, at);
    if (paint) this.recordRoleStyle({ selector: { target: 'visibility-icon', ...(visibility && { visibility }), cascade: 'source-order' },
      style: paint.style, ...(dark && { colorScheme: 'dark' as const }) }, at, at);
  }

  /** PlantUML 1.2026.8 applies ActivityBarColor to the fill
   * of compact bars. State and classic bars have no source
   * outline. Compact Activity uses its fill as a one-unit pen.
   * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
   * https://plantuml.com/activity-diagram-beta */
  private assignActivityBarPaint(raw: string, at: SourceLocation, qualifier?: string): void {
    if (qualifier) {
      this.warning('Qualified ActivityBarColor has no native bar paint effect.', at,
        'Use the unqualified property or an explicit canonical node style.');
      return;
    }
    const hint = 'Use a CSS color, hexadecimal value or two gradient stops.';
    try {
      const background = parseBackgroundPaint(raw, false, { allowStopHash: true });
      if (!background) {
        this.error = this.syntax('Unknown Activity bar color.', at, hint);
        return;
      }
      for (const diagram of compactWorkflowFamilies) {
        const kinds = diagram === 'state' ? ['fork', 'join'] : ['fork', 'join', 'synchronization'];
        for (const kind of kinds) this.recordNodePaint({ target: 'node', cascade: 'source-order', diagram, kind },
          this.barPaint(background, diagram), at);
      }
    } catch (error) {
      if (!(error instanceof PaintError)) throw error;
      this.error = this.syntax(error.message, { ...at, column: at.column + error.offset }, hint);
    }
  }

  private barPaint(background: NonNullable<FrameStyle['background']>, diagram: DiagramType): FrameStyle {
    const color = typeof background === 'string' ? background : colorHex(background.from)!;
    return { color, background, ...(typeof background !== 'string' && { strokeGradient: background }),
      fill: 'solid', width: diagram === 'state' || this.options.classicActivity ? 0 : 1 };
  }

  private recordNodePaint(
    selector: StyleSelector & { target: 'node' }, style: NodePaint, at: SourceLocation,
  ): StyleRule {
    const rule: StyleRule = { selector, style };
    const path = this.recordRule(rule, at);
    for (const key of Object.keys(style)) this.map[path + '.style.' + key] = at;
    return rule;
  }

  /** PlantUML Style “Additional visuals and effects” defines the source
   * distance. The v1.2026.8 reader normalizes to digits and decimal
   * points. A malformed value matters only if it survives the cascade
   * on an existing shape. Keep a zero placeholder in the same rule
   * position until diagram and node selection are known.
   * https://plantuml.com/style
   * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
  private recordShapeShadow(selectors: readonly (StyleSelector & { target: 'node' })[], raw: string,
    at: SourceLocation): void {
    const distance = this.readShapeShadow(raw, at);
    const rules = selectors.map(selector => this.recordNodePaint(selector, { shadow: distance ?? 0 }, at));
    if (distance === undefined) this.invalidShadows.push({ rules, at });
  }

  private readShapeShadow(raw: string, at: SourceLocation): number | undefined {
    const decimal = raw.replace(/[^0-9.]/g, '');
    const distance = Number(decimal);
    if (!decimal.length || !Number.isFinite(distance)) return;
    if (decimal !== raw) this.warning(
      'This Shadowing value uses native digit/decimal normalization. Signs, quotes and units are discarded.', at, shadowHint);
    return distance;
  }

  private checkShapeShadowValues(type: DiagramType, nodes: readonly ShadowNode[]): void {
    if (!this.invalidShadows.length || this.error) return;
    const possible = orderedDiagramRules({ type, styleRules: this.rules }).filter(
      rule => (rule.selector.target === 'node' || rule.selector.target === 'element') &&
        'shadow' in rule.style && rule.style.shadow !== undefined);
    const winning = new Set(nodes.filter(node => node.style?.shadow === undefined)
      .map(node => matchingGraphTextRules(possible, node, node).at(-1)));
    for (const { rules, at } of this.invalidShadows) {
      if (rules.some(rule => winning.has(rule))) {
        this.error = this.syntax('Shadowing needs a finite decimal distance.', at, shadowHint);
        return;
      }
      const index = this.rules.indexOf(rules[0]!);
      this.diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-style-noop',
        path: `styleRules.${index}.style.shadow`, location: at,
        message: 'This invalid Shadowing value is inactive on the current shapes or overridden by a later rule.',
        hint: shadowHint }, this.lines));
    }
  }

  /** PlantUML v1.2026.8 applies Shadowing and RoundCorner to the
   * Class and Object box roles. An Interface lollipop and a header
   * are separate consumers. Match explicit notation so one Class
   * rule can reach multiple classifier kinds. RoundCorner names
   * the diameter. The canonical model stores the radius.
   * https://plantuml.com/style-evolution#faebbd3c7bf835b5
   * https://plantuml.com/class-diagram#8b64d7547fa4f699
   * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
  private classifierBoxCss(scopes: readonly string[], field: 'shadowing' | 'roundcorner' | 'diagonalcorner',
    raw: string, at: SourceLocation): boolean {
    if (!scopes.some(scope => ['class', 'object'].includes(scope.toLowerCase()))) return false;
    const scope = graphCssFontScope(scopes, diagramScopes);
    if (!scope || (scope.role !== 'class' && scope.role !== 'object') || field === 'diagonalcorner') {
      this.warning('This property and selector have no native classifier box effect.', at,
        'Use Shadowing or RoundCorner on the class or object box selector.');
      return true;
    }
    const kinds = scope.role === 'object' ? ['object'] : boxedClassifierKinds.filter(kind => kind !== 'object');
    const selectors = (scope.family ?? [undefined]).flatMap(diagram => kinds.map(kind => ({
      target: 'node' as const, kind, notation: 'classifier-box' as const, cascade: 'source-order' as const,
      ...(diagram && { diagram }), ...(scope.stereotype !== undefined && { stereotype: scope.stereotype,
        stereotypePriority: 'first' as const, excludeKinds: ['initial', 'final', 'choice'] }),
    })));
    if (field === 'shadowing') {
      this.recordShapeShadow(selectors, raw, at);
      return true;
    }

    const cornerRadius = this.readRoundedCorner(raw, at);
    if (cornerRadius !== undefined) for (const selector of selectors) this.recordNodePaint(selector, { cornerRadius }, at);
    return true;
  }

  private readRoundedCorner(raw: string, at: SourceLocation): number | undefined {
    const decimal = raw.replace(/[^0-9.]/g, '');
    const diameter = Number(decimal);
    const hint = 'Use a nonnegative decimal diameter such as 20.';
    if (!Number.isFinite(diameter)) {
      this.error = this.syntax('Corner size needs a finite decimal distance.', at, hint);
      return;
    }
    if (decimal !== raw) this.warning(
      'This RoundCorner value uses native digit/decimal normalization. Signs, quotes and units are discarded.', at, hint);
    return diameter / 2;
  }

  private assignTerminalPaint(key: string, value: string, origin: SourceLocation, at: SourceLocation, qualifier?: string): void {
    if (qualifier || key.startsWith('state')) {
      this.warning('This terminal color property has no native symbol effect.', origin,
        'Use unqualified ActivityStartColor or ActivityEndColor on Activity source.');
      return;
    }
    const kind = key === 'activitystartcolor' ? 'initial' : 'final';
    const rule: StyleRule = { selector: { target: 'node', cascade: 'source-order', kind }, style: {} };
    this.recordRule(rule, at);
    this.terminalPaint.push({ rule, value, origin, at });
  }

  /** PlantUML 1.2026.8 assigns ActivityStartColor to the initial
   * fill and ActivityEndColor to the final outline. Keep authored
   * rule order and validate paint after the source family settles.
   * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8
   * https://plantuml.com/activity-diagram-legacy#7aa53dbdfc2137bf */
  private finishTerminalPaint(type: DiagramType): void {
    if (!this.terminalPaint.length) return;
    if (type !== 'activity' && type !== 'flowchart') {
      const inactive = new Set(this.terminalPaint.map(entry => entry.rule));
      for (const entry of this.terminalPaint) this.warning(
        'This Activity terminal color has no native symbol effect in this diagram family.', entry.origin,
        'Use Activity source or a canonical node style.');
      const retained: StyleRule[] = [];
      const nextIndex = this.rules.map(rule => inactive.has(rule) ? -1 : retained.push(rule) - 1);
      const locations: SourceMap = {};
      for (const [field, origin] of Object.entries(this.map)) {
        const rule = /^styleRules\.(\d+)(.*)$/.exec(field);
        if (!rule) continue;
        const index = nextIndex[Number(rule[1])];
        if (index === undefined) continue;
        delete this.map[field];
        if (index >= 0) locations[`styleRules.${index}${rule[2]}`] = origin;
      }
      Object.assign(this.map, locations);
      this.rules.splice(0, this.rules.length, ...retained);
      return;
    }
    const hint = 'Use a CSS color, a full hexadecimal value or two gradient stops.';
    for (const entry of this.terminalPaint) {
      const { rule, value, at } = entry;
      const index = this.rules.indexOf(rule);
      if (index < 0 || rule.selector.target !== 'node') continue;
      try {
        const paint = parseBackgroundPaint(value, true);
        if (!paint) {
          this.error = this.syntax('Unknown Activity terminal color.', at, hint);
          return;
        }
        if (rule.selector.kind === 'initial') {
          rule.style = { background: paint };
          this.map[`styleRules.${index}.style.background`] = at;
        } else {
          rule.style = typeof paint === 'string' ? { color: paint }
            : { color: colorHex(paint.from)!, strokeGradient: paint };
          this.map[`styleRules.${index}.style.color`] = at;
          if (typeof paint !== 'string') this.map[`styleRules.${index}.style.strokeGradient`] = at;
        }
      } catch (error) {
        if (!(error instanceof PaintError)) throw error;
        this.error = this.syntax(error.message, { ...at, column: at.column + error.offset }, hint);
        return;
      }
    }
  }

  private assignClassicActivityShape(value: string, at: SourceLocation, stereotype?: string): void {
    const choice = value.trim().toLowerCase();
    if (choice !== 'octagon' && choice !== 'roundbox') this.warning(
      'This activityShape value selects the native roundBox fallback.', at,
      'Write octagon or roundBox as a single unquoted value.');
    this.classicActivityShapes.push({ shape: choice === 'octagon' ? 'octagon' : 'round-box',
      qualifier: stereotype?.trim().toLowerCase(), at });
  }

  /** PlantUML legacy Activity “Change shape to octagon”. Apply the
   * final value of each property after source endpoint identities
   * settle. A qualifier overrides the global default even when
   * the global declaration appears later on the same page.
   * https://plantuml.com/activity-diagram-legacy#41b2bdc86f9ecccb */
  applyClassicActivityShapes(nodes: Pick<DiagramNode, 'kind' | 'stereotype' | 'activityShape'>[]): void {
    const byQualifier = new Map(this.classicActivityShapes.map(rule => [rule.qualifier, rule]));
    for (const [index, node] of nodes.entries()) {
      if (node.kind !== 'action' && node.kind !== 'process') continue;
      const specific = node.stereotype ? byQualifier.get(node.stereotype.toLowerCase()) : undefined;
      const rule = specific ?? byQualifier.get(undefined);
      if (rule?.shape !== 'octagon') continue;
      node.activityShape = 'octagon';
      this.map[`nodes.${index}.activityShape`] = rule.at;
    }
  }

  finish(type: DiagramType, annotations: Pick<DiagramInput, AnnotationRole>, sizing?: ExportOptions, arrangedLanes: string[] = [],
    graphNodes: readonly ShadowNode[] = this.graphNodes ?? []): {
    theme?: string; colorMode?: ColorMode; styleRules?: StyleRule[]; pageStyle?: PageStyle; exportOptions?: ExportOptions; linkOptions?: HyperlinkOptions;
    stereotypeDelimiters?: Diagram['stereotypeDelimiters']; messageLabelSpan?: 'participants' | 'diagram';
    layoutOptions?: GraphLayoutOptions;
    visibilityIcons?: VisibilityIcons;
    templateDisplay?: GraphDiagram['templateDisplay']; notices?: Diagram['notices'];
  } {
    const border = this.border.finish();
    this.error = this.border.error;
    const visibilityIcons = this.finishVisibilitySize(type);
    const structural = graphTypes.includes(type as typeof graphTypes[number]) &&
      !(type === 'activity' && this.options.workflowMargin);
    if (!this.options.classicActivity) {
      for (const rule of this.classicActivityShapes) this.warning(
        'activityShape applies to classic Activity and Flowchart source.', rule.at,
        'Use classic quoted activity arrows, or set activityShape on a canonical node.');
    }
    this.finishTerminalPaint(type);
    const spacing = this.graphSpacing.finish(structural, this.lines, this.map, this.diagnostics);
    const engine = this.layoutEngine.finish(structural, this.lines, this.map, this.diagnostics);
    const uniformClassifierWidth = this.uniformWidth.finish(this.graphNodes,this.lines,this.map,this.diagnostics);
    const aspect = this.graphAspect.finish(structural && engine !== 'elk' && engine !== 'smetana',
      this.lines, this.map, this.diagnostics);
    const routing = this.edgeRouting.finish(structural, this.lines, this.map, this.diagnostics);
    const grouping = this.inheritanceGrouping.finish(type === 'class' || type === 'object', this.lines, this.map, this.diagnostics);
    const balanceInterfaceLabels = this.finishInterfaceLabelBalance(structural);
    const conditionalLayout = this.finishConditionalLayout(type);
    this.workflowConditionViews = resolveWorkflowConditionViews(this.conditionViewSettings, Boolean(this.options.workflowMargin),
      this.lines, this.diagnostics);
    const laneSizing = this.finalSwimlaneSizing(arrangedLanes.length > 0);
    const swimlaneWidth = this.finishSwimlaneWidth(laneSizing.get('swimlanewidth'));
    const laneWrap = laneSizing.get('swimlanewraptitlewidth');
    const layoutOptions = engine || uniformClassifierWidth !== undefined || aspect.ratio !== undefined || routing || grouping.threshold || balanceInterfaceLabels !== undefined || conditionalLayout || swimlaneWidth !== undefined ? { ...spacing.options,
      ...(engine && {engine}), ...(uniformClassifierWidth !== undefined && {uniformClassifierWidth}),
      ...(aspect.ratio !== undefined && { aspectRatio: aspect.ratio }),
      ...(routing && { edgeRouting: routing }),
      ...(grouping.threshold && { groupInheritance: grouping.threshold }),
      ...(balanceInterfaceLabels !== undefined && { balanceInterfaceLabels }),
      ...(conditionalLayout && { conditionalLayout }),
      ...(swimlaneWidth !== undefined && { swimlaneWidth }),
    } : spacing.options;
    const layoutTrace = this.layoutTrace.finish(structural,engine,this.lines,this.map,this.diagnostics);
    const genericDisplay = graphTypes.includes(type as typeof graphTypes[number]) ? this.genericDisplay : undefined;
    if (this.genericDisplay) {
      this.map.templateDisplay = this.genericDisplay.at;
      if (!genericDisplay) this.warning('GenericDisplay has no native effect in this diagram family.', this.genericDisplay.at,
        'Use this property with classifier template signatures.');
    }
    this.error ??= spacing.error;
    this.error ??= aspect.error;
    this.error ??= grouping.error;
    if (this.captionTabSize?.overflow && type !== 'sequence') this.error ??= this.syntax(
      'tabSize exceeds the native signed 32-bit integer range.', this.captionTabSize.at,
      'Use an unsigned integer at most 2147483647. Values outside 1..6 retain eight-column native stops; native graph rendering fails on integer overflow.');
    if (type !== 'state' && this.stateCaptionPlacement) this.diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-label-placement-noop', path: '$', location: this.stateCaptionPlacement.at,
      message: 'stateDiagramEdgeLabelStyle has no native effect outside State diagrams.',
      hint: 'Use State source, or explicit canonical labelPlacement on another graph family.',
    }, this.lines));
    if (type !== 'sequence') {
      this.finishBoxBoundaryPadding(false);
      this.finishFrameShadows([], type, graphNodes);
    }
    if (type !== 'sequence' && this.participantUnderline) {
      this.warning('sequenceParticipant has no effect outside sequence participant headers.', this.participantUnderline.location,
        'Use Sequence source, or canonical Participant.headerUnderline for individual captions.');
    }
    // A matching Class/Component namespace styles its description
    // shapes without claiming object-box captions. Apply the exclusion
    // only for the active family; the other emitted scopes stay portable.
    // https://plantuml.com/style-evolution
    // https://plantuml.com/object-diagram
    if (diagramScopes.classdiagram!.includes(type) || diagramScopes.componentdiagram!.includes(type)) {
      for (const { selector } of this.descriptionFontRules) {
        if (selector.diagram === type && 'descriptionShape' in selector && selector.descriptionShape !== undefined)
          selector.excludeKinds = [...new Set([...(selector.excludeKinds ?? []), 'object'])];
      }
    }
    if (!this.error) this.checkFontSizes(type, annotations, arrangedLanes, graphNodes);
    // Compact wrap defaults are collected in their own source order
    // and lower after the ordinary text and frame declarations.
    for (const { width, location, valueLocation, family } of this.pendingWidths.splice(0))
      this.recordAnnotationText('legend', { wrapWidth: width }, location, valueLocation, family);
    // The compact stylesheet overrides the legacy wrapping default.
    // Keep the order within each dialect and retain each rule's origin.
    for (const declarations of [this.arrowWidths.legacy, this.arrowWidths.css]) {
      for (const { width, origin, families, stereotypes } of declarations.splice(0)) {
        for (const diagram of families) {
          for (const stereotype of stereotypes ?? [undefined]) {
            const scope = { cascade: 'source-order' as const, diagram,
              ...(stereotype !== undefined && { stereotype, stereotypePriority: 'first' as const }) };
            const rule: StyleRule = diagram === 'sequence'
              ? { selector: { target: 'message', ...scope }, style: { text: { wrapWidth: width } } }
              : { selector: { target: 'edge', ...scope }, style: { text: { wrapWidth: width } } };
            const path = this.recordRule(rule, origin);
            this.map[path + '.style.text'] = origin;
          }
        }
      }
    }
    this.resetScalarArrowDefaults();
    if (this.legacyTextPadding) {
      const { value, at } = this.legacyTextPadding;
      for (const target of legacyTextPaddingTargets) {
        this.recordRoleStyle({ selector: { target }, style: { text: { padding: value } } } as StyleRule, at, at);
      }
    }
    if (laneWrap) this.finishSwimlaneWrap(laneWrap);
    this.checkShapeShadowValues(type, graphNodes);
    this.finishPackageStyles(this.graphNodes ?? []);
    const withTrace = layoutTrace === undefined ? sizing : { ...sizing,layoutTrace };
    const exportOptions = Object.keys(this.svg).length ? { ...withTrace, svg: { ...sizing?.svg, ...this.svg } } : withTrace;
    const notices = sourceNoticeBlocks(this.sourceNoticeRows, this.map, this.lines);
    return {
      ...(notices.length && { notices }),
      ...(this.theme !== undefined && { theme: this.theme }),
      ...(this.colorMode !== undefined && { colorMode: this.colorMode }),
      ...(this.rules.length && { styleRules: this.rules }),
      ...(visibilityIcons && { visibilityIcons }),
      ...(border && { pageStyle: { border } }),
      ...(exportOptions && { exportOptions }),
      ...(Object.keys(this.linkOptions).length && { linkOptions: this.linkOptions }),
      ...(this.stereotypeDelimiters && { stereotypeDelimiters: this.stereotypeDelimiters }),
      ...(this.messageLabelSpan && { messageLabelSpan: this.messageLabelSpan }),
      ...(layoutOptions && { layoutOptions }),
      ...(genericDisplay && { templateDisplay: genericDisplay.value }),
    };
  }

  /** PlantUML issue 1460 identifies this legacy spelling. Only the
   * final unqualified value can change the measured Description view.
   * https://github.com/plantuml/plantuml/issues/1460 */
  private finishInterfaceLabelBalance(structural: boolean): boolean | undefined {
    if (!structural) {
      for (const { at } of this.interfaceLabelBalance)
        this.warning('fixCircleLabelOverlapping has no native effect in this diagram family.', at);
      return;
    }
    const setting = this.interfaceLabelBalance.at(-1);
    if (!setting) return;
    const { raw, at } = setting;
    if (!this.graphNodes?.some(node => node.kind === 'provided-interface' || node.kind === 'required-interface'
      || node.descriptionShape === 'interface' || node.descriptionShape === 'circle')) {
      this.warning('fixCircleLabelOverlapping has no native effect without Description circle or interface views.', at,
        'Use a Component interface or Description circle, or choose canonical balanceInterfaceLabels for a compact Class interface.');
      return;
    }
    const path = 'layoutOptions.balanceInterfaceLabels';
    this.map[path] = at;
    if (!/^(?:true|false)$/i.test(raw)) this.diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-style-noop', path, location: at,
      message: 'fixCircleLabelOverlapping uses the native false fallback.', hint: 'Use unquoted true or false.',
    }, this.lines));
    return raw.toLowerCase() === 'true';
  }

  /** PlantUML Activity, “Several tests (vertical mode)”. A pragma
   * belongs to the whole diagram. Read through the full body, so the
   * last declaration applies to predicates on either side of it.
   * https://plantuml.com/activity-diagram-beta#306ae00197babd1f */
  private finishConditionalLayout(type: DiagramType): GraphLayoutOptions['conditionalLayout'] {
    const selected = this.conditionalLayout;
    if (!selected) return;
    const { layout, fallback, at } = selected;
    if (type !== 'activity' && type !== 'flowchart') {
      this.diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-pragma-noop', path: '$', location: at,
        message: 'useVerticalIf has no layout effect in this diagram dialect.',
        hint: 'Use this pragma with modern Activity if/elseif chains.',
      }, this.lines));
      return;
    }
    const path = 'layoutOptions.conditionalLayout';
    this.map[path] = at;
    if (fallback) this.diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-pragma-fallback', path, location: at,
      message: 'This useVerticalIf value selects horizontal layout.',
      hint: 'Use !pragma useVerticalIf on or off to make the layout explicit.',
    }, this.lines));
    return layout;
  }

  /** PlantUML’s global width and title-wrap aliases resolve as final
   * diagram settings. Resolve one value per property after lane selection.
   * https://forum.plantuml.net/5201/please-provide-a-skinparam-to-set-the-swimlanes-width
   * https://plantuml.com/activity-diagram-beta#dadd115c61036c7a */
  private finalSwimlaneSizing(arrangedLanes: boolean): Map<SwimlaneSizingKey, SwimlaneSizingValue> {
    const chosen = new Map<SwimlaneSizingKey, SwimlaneSizingValue>();
    for (const entry of this.swimlaneSizing) {
      if (!arrangedLanes || entry.qualified) {
        this.warning(`${entry.key} has no effect without an unqualified arranged workflow lane setting.`, entry.at,
          'Use the global property with compact Activity or Flowchart lanes.');
      } else chosen.set(entry.key, entry);
    }
    return chosen;
  }

  private finishSwimlaneWidth(global: SwimlaneSizingValue | undefined): GraphLayoutOptions['swimlaneWidth'] {
    if (!global) return;
    const { value, at } = global;
    const width = /^\d+$/.test(value) ? Number(value) : 0;
    if (width > 2147483647) {
      this.error = { ...this.syntax('swimlaneWidth exceeds the portable integer range.', at,
        'Use a whole number through 2147483647.'), code: 'text-unsupported', endLocation: { ...at, column: at.column + value.length } };
      return;
    }
    const selected = value.toLowerCase() === 'same' ? 'same' : width;
    if (!selected) {
      this.warning('swimlaneWidth selects automatic lane widths.', at, 'Use same or a positive whole number for a minimum width.');
      return;
    }
    this.map['layoutOptions.swimlaneWidth'] = at;
    return selected;
  }

  private finishSwimlaneWrap({ value, at }: SwimlaneSizingValue): void {
    const numeric = Number(value);
    const valid = /^-?\d+$/.test(value) && Number.isInteger(numeric) && Math.abs(numeric) <= 2147483647;
    const wrapWidth = valid ? Math.abs(numeric) : 0;
    const rule = this.recordRule({ selector: { target: 'node-header', kind: 'swimlane' }, style: { text: { wrapWidth } } }, at);
    const path = rule + '.style.text.wrapWidth';
    this.map[path] = at;
    if (!valid) this.diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-style-noop', path, location: at,
      message: 'swimlaneWrapTitleWidth uses the native zero fallback.',
      hint: 'Use an integer logical-pixel width, or zero to keep authored line breaks.' }, this.lines));
  }

  private syntax(message: string, location: SourceLocation,
    hint = 'Use a CSS color name or two color stops joined by -, |, / or \\.'): Diagnostic {
    return withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', message, hint, location }, this.lines);
  }

  private warning(message: string, location: SourceLocation, hint?: string): void {
    this.diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-style-noop', path: '$', message, location, ...(hint && { hint }),
    }, this.lines));
  }

  /** PlantUML Style discussion #882 pairs a dark color with its
   * ordinary declaration. Keeping that cascade position lets a later
   * arrow rule retain its ordinary value in both schemes.
   * https://github.com/plantuml/plantuml/discussions/882 */
  private pairMediaColors(first: number): void {
    const anchors = new Map<string, number>();
    const variants = new Map<number, number[]>();
    const order: number[] = [];
    for (const [index, rule] of this.rules.entries()) {
      if (index < first) {
        order.push(index);
        continue;
      }
      const textFields = 'text' in rule.style && rule.style.text ? Object.keys(rule.style.text).sort() : [];
      const key = JSON.stringify([rule.selector, Object.keys(rule.style).sort(), textFields]);
      if (rule.colorScheme === undefined) anchors.set(key, index);
      const anchor = rule.colorScheme === 'dark' ? anchors.get(key) : undefined;
      if (anchor === undefined) order.push(index);
      else {
        const prior = variants.get(anchor);
        if (prior) prior.push(index);
        else variants.set(anchor, [index]);
      }
    }
    if (!variants.size) return;
    const positions = order.flatMap(index => [index, ...variants.get(index) ?? []]);
    const paired = positions.map(index => this.rules[index]!);
    for (const [index, rule] of paired.entries()) this.rules[index] = rule;
    reorderIndexedLocations(this.map, 'styleRules', positions);
  }

  private darkProperty(token: string, location: SourceLocation, scopes: readonly string[], declarationColumn: number, stylesheet: number): void {
    const property = styleProperty.exec(token);
    const name = property?.[1];
    const field = name?.toLowerCase();
    const origin = { ...location, column: declarationColumn };
    if (field && !darkColorProperties.has(field)) {
      this.warning(`Media property ${name} has no implemented dark color effect.`, origin);
      return;
    }
    const start = this.rules.length;
    this.property(token, location, scopes, declarationColumn, stylesheet, true);
    if (field === 'backgroundcolor' && this.error?.location) {
      // The native media reader measures the background value's error
      // offset from the property's start. Preserve the offset for gradients.
      const column = this.error.location.column - property!.indices![2]![0];
      this.error = withSourceContext({ ...this.error, location: { ...location, column }, endLocation: undefined }, this.lines);
    }
    for (let index = start; index < this.rules.length; index++) {
      const rule = this.rules[index]!;
      rule.colorScheme = 'dark';
      const path = `styleRules.${index}`;
      this.map[path + '.colorScheme'] = origin;
      if ('background' in rule.style && rule.style.background !== undefined) this.map[path + '.style.background'] = origin;
    }
  }

  /** PlantUML “Style (or CSS like style)” defines the CSS paint
   * vocabulary. In v1.2026.8 the compact end role selects the
   * modern Activity flow final, or the classic/State final. Keep
   * this factory choice in source lowering so the renderer sees
   * canonical kinds and paint fields. The State fork and join
   * roles are local to State. activityBar selects all three
   * workflow bar kinds where their factories support them.
   * https://plantuml.com/style-evolution#faebbd3c7bf835b5
   * https://github.com/plantuml/plantuml/releases/tag/v1.2026.8 */
  private compactSymbolCss(scopes: readonly string[], field: string, raw: string, at: SourceLocation): boolean {
    const roles = scopes.filter(scope => compactPaintRoles.has(scope));
    const role = roles.at(-1);
    if (!role) return false;
    const diagramScopesSeen = scopes.filter(scope => Object.hasOwn(diagramScopes, scope));
    const localScopes = scopes.filter(scope => !compactPaintRoles.has(scope) &&
      !Object.hasOwn(diagramScopes, scope) && scope !== 'root' && scope !== 'element');
    const bar = compactBarRoles.has(role);
    // The observed CSS history* alias still selects shallow History.
    // Canonical deep-history selectors can style H* independently.
    const history = role === 'history' || role === 'history*';
    const hint = 'Use a supported circle or bar role directly inside root, element or a diagram scope.';
    const validShape = roles.length === 1 || (roles.length === 2 && roles[0] === 'circle' && compactCircleRoles.has(role) && role !== 'circle');
    if (localScopes.length || diagramScopesSeen.length > 1 || !validShape) {
      this.warning('This compact symbol descendant has no native effect.', at, hint);
      return true;
    }

    const families = diagramScopesSeen.length ? diagramScopes[diagramScopesSeen[0]!]! : compactWorkflowFamilies;
    const selectors = families.flatMap(diagram => {
      if (!(compactWorkflowFamilies as readonly DiagramType[]).includes(diagram)) return [];
      const state = diagram === 'state', classic = Boolean(this.options.classicActivity);
      const kinds = compactHistoryRoles.has(role) ? history && state ? ['history'] : []
        : role === 'activitybar' ? state ? ['fork', 'join'] : ['fork', 'join', 'synchronization']
        : bar ? state ? [role] : []
        : role === 'circle' ? state ? ['initial', 'final'] : ['initial', 'final', 'flow-final', 'flow-connector']
        : role === 'start' ? ['initial'] : role === 'end' ? [state || classic ? 'final' : 'flow-final']
        : state || classic ? [] : ['final'];
      return kinds.map(kind => ({ target: 'node' as const, cascade: 'source-order' as const, diagram, kind }));
    });
    if (selectors.length && field === 'shadowing') {
      this.recordShapeShadow(selectors, raw, at);
      return true;
    }
    if (selectors.length && /^(?:padding|margin|minimumwidth|maximumwidth|horizontalalignment|roundcorner|diagonalcorner|hyperlink)/.test(field)) {
      this.diagnostics.push(withSourceContext({ severity: 'warning', code: 'text-style-unsupported',
        path: '$', location: at, message: 'This compact circle property has no implemented effect.',
        hint: 'Use the documented compact symbol paints or a canonical node style.' }, this.lines));
      return true;
    }
    if (selectors.length && history && fontProperty(field)) {
      const text = this.readTypography(field, raw, at, false);
      if (text) for (const selector of selectors) this.recordRoleStyle(
        { selector: { ...selector, target: 'node-header' }, style: { text: text.text } }, at, at);
      return true;
    }
    if (!selectors.length || (bar ? field !== 'backgroundcolor' : !compactCircleProperties.has(field))) {
      this.warning('This property has no native compact symbol effect.', at, bar
        ? 'Use BackgroundColor or Shadowing on a compact bar.'
        : 'Use BackgroundColor, LineColor, LineThickness, numeric LineStyle or Shadowing on a circle role.');
      return true;
    }
    let value = raw;
    if (field === 'linestyle' && /^(?:solid|dashed|dotted|bold)$/i.test(value)) {
      if (value.toLowerCase() !== 'solid') this.warning('This compact LineStyle word selects the native solid fallback.', at,
        'Use a numeric dash-gap pattern such as 4-2.');
      value = '0';
    }
    const paint = annotationFramePaint(field, value)!;
    if ('error' in paint) {
      this.error = this.syntax(paint.message, at, 'Use a named color, hexadecimal paint or a finite stroke value.');
      if (paint.error === 'unsupported') this.error.code = 'text-unsupported';
      return true;
    }
    if (paint.warning) this.warning(paint.warning, at);
    for (const selector of selectors)
      this.recordNodePaint(selector, bar ? this.barPaint(paint.style.background!, selector.diagram) : paint.style, at);
    return true;
  }

  /** PlantUML Sequence, “Grouping message” and “Color a group
   * message”. Global Group paint has a structural stencil scope and
   * a Sequence frame scope. GroupHeader and guard typography have
   * independent selectors. The frame qualifier excludes partitions.
   * https://plantuml.com/sequence-diagram
   * https://plantuml.com/style-evolution */
  private assignGroupCss(header: boolean, field: string, raw: string, family: readonly DiagramType[] | undefined,
    origin: SourceLocation, valueAt: SourceLocation): void {
    const emit = (target: 'frame' | 'frame-tab' | 'frame-header' | 'frame-label' | 'operand', style: Style,
      diagram?: DiagramType) => this.recordRoleStyle({ selector: { target, cascade: 'source-order',
        ...(diagram && { diagram }), ...(target !== 'operand' && { notation: 'interaction-frame' }) },
      style } as StyleRule, origin, valueAt);
    const scopes = family ?? [undefined];
    const groupDiagrams = scopes.filter(diagram => diagram !== 'sequence');
    const interaction = !family || family.includes('sequence');
    const body = (style: NodePaint, tab: boolean) => [
      ...groupDiagrams.map(diagram => this.recordNodePaint({ target: 'node', kind: 'group', cascade: 'source-order',
        ...(diagram && { diagram }) }, style, origin)),
      ...(interaction ? [emit('frame', style, 'sequence'), ...(tab ? [emit('frame-tab', {}, 'sequence')] : [])] : []),
    ];
    if (fontProperty(field)) {
      const text = this.readFrameTypography(field, raw, origin);
      if (text) for (const diagram of scopes) {
        emit(header ? 'frame-header' : 'frame-label', { text }, diagram);
        if (!header) emit('operand', { text }, diagram);
      }
      return;
    }
    if (field === 'horizontalalignment') {
      if (!header && !groupDiagrams.length) {
        this.warning('This alignment declaration has no native effect on the selected text parts.', origin);
        return;
      }
      const { text, warning } = annotationAlignment(raw);
      if (warning) this.warning(warning, origin);
      if (header) for (const diagram of scopes) emit('frame-header', { text }, diagram);
      else for (const diagram of groupDiagrams) for (const descriptionShape of descriptionShapes) {
        if (descriptionShape === 'circle') continue;
        for (const target of ['node-header', 'node-member', 'node-stereotype'] as const)
          this.recordRoleStyle({ selector: { target, kind: 'group', descriptionShape, cascade: 'source-order',
            ...(diagram && { diagram }) }, style: { text } }, origin, valueAt);
      }
      return;
    }
    if (!header && field === 'roundcorner') {
      const cornerRadius = this.readRoundedCorner(raw, origin);
      if (cornerRadius !== undefined) body({ cornerRadius }, false);
      return;
    }
    if (!header && field === 'shadowing') {
      const distance = this.readShapeShadow(raw, origin);
      const rules = body({ shadow: distance ?? 0 }, false);
      if (distance === undefined) this.invalidFrameShadows.push({ rules, at: origin });
      return;
    }
    const value = this.namedSequenceStroke(header ? 'groupHeader' : 'group', field, raw, origin);
    const paint = this.parseFramePaint(field, value, origin);
    if (paint) {
      if (header) for (const diagram of scopes) emit('frame-tab', paint.style, diagram);
      else body(paint.style, true);
    } else if (!this.error) this.warning(`This ${field} property has no native group effect in this scope.`, origin);
  }

  /** PlantUML Sequence, “Reference”, and Commons, “Mainframe”. A
   * reference draws a separate tab and caption, while a mainframe has
   * one heading around the whole diagram. A scoped Mainframe Shadowing
   * rule carries the interaction-frame qualifier and stays dormant.
   * https://plantuml.com/sequence-diagram
   * https://plantuml.com/commons
   * https://plantuml.com/style-evolution */
  private assignReferenceFrameCss(role: 'reference' | 'referenceheader' | 'header' | 'mainframe', key: string,
    value: string, family: readonly DiagramType[] | undefined, origin: SourceLocation,
    valueAt: SourceLocation): void {
    const field = key.toLowerCase();
    const outer = role === 'mainframe';
    const header = role === 'referenceheader' || role === 'header';
    const body = outer ? 'frame' : 'reference';
    const emit = (target: 'frame' | 'reference' | 'reference-tab' | 'reference-label' | 'reference-header',
      style: Style, notation?: 'interaction-frame') => (family ?? [undefined]).map(diagram =>
      this.recordRoleStyle({ selector: { target, cascade: 'source-order', ...(outer && { kind: 'mainframe' }),
        ...(diagram && { diagram }), ...(notation && { notation }) }, style } as StyleRule, origin, valueAt));
    if (fontProperty(field)) {
      const text = this.readFrameTypography(field, value, origin);
      if (text) emit(outer ? 'frame' : header ? 'reference-header' : 'reference-label', { text });
    } else if (field === 'horizontalalignment') {
      if (role === 'reference') {
        const alignment = annotationAlignment(value);
        if (alignment.warning) this.warning(alignment.warning, origin);
        emit('reference-label', { text: alignment.text });
      } else this.warning('This alignment declaration has no native effect on the selected text parts.', origin);
    } else if (field === 'roundcorner' && !header) {
      const cornerRadius = this.readRoundedCorner(value, origin);
      if (cornerRadius !== undefined) emit(body, { cornerRadius });
    } else if (field === 'shadowing' && !header) {
      const distance = this.readShapeShadow(value, origin);
      const rules = emit(body, { shadow: distance ?? 0 }, outer ? 'interaction-frame' : undefined);
      if (distance === undefined) this.invalidFrameShadows.push({ rules, at: origin });
    } else if (['backgroundcolor', 'linecolor', 'linestyle', 'linethickness'].includes(field)) {
      const paint = this.parseFramePaint(field, value, origin);
      if (paint) {
        emit(header ? 'reference-tab' : body, paint.style);
        if (role === 'reference') emit('reference-tab', {});
      }
    } else if (['roundcorner', 'diagonalcorner', 'shadowing'].includes(field)) {
      this.warning(`Style ${role} ${key} has no native effect on this frame part.`, origin);
    } else this.warning(`Unknown style property ${key} has no effect, matching native acceptance.`, origin);
  }

  private readFrameTypography(field: FontProperty, value: string, origin: SourceLocation): TextStyle | undefined {
    const typography = this.readTypography(field, value, origin, false);
    if (typography?.overflow) {
      this.error = this.syntax('FontSize digits exceed the native signed 32-bit integer range.', origin,
        'Use a font size through 2147483647.');
      return;
    }
    return typography?.text;
  }

  /** PlantUML “Style (or CSS like style)”, Properties that can be
   * styled. The box role in v1.2026.8 owns its stroke, typography and
   * round corner diameter. Spacing comes from BoxPadding. Its optional
   * inline color supplies a solid fill after the role defaults.
   * https://plantuml.com/style-evolution
   * https://plantuml.com/sequence-diagram */
  private assignSequenceBoxCss(field: string, value: string, family: readonly DiagramType[] | undefined,
    origin: SourceLocation, valueLocation: SourceLocation): void {
    let style: Style | undefined;
    if (fontProperty(field)) {
      const typography = this.readFrameTypography(field, value, origin);
      if (typography) style = { text: typography };
    } else if (field === 'horizontalalignment') {
      const alignment = annotationAlignment(value);
      if (alignment.warning) this.warning(alignment.warning, origin);
      style = { text: alignment.text };
    } else if (field === 'roundcorner') {
      const cornerRadius = this.readRoundedCorner(value, origin);
      if (cornerRadius !== undefined) style = { cornerRadius };
    } else {
      style = this.parseFramePaint(field, value, origin)?.style;
      if (!style && !this.error) this.warning(`The box selector has no native ${field} effect.`, origin,
        'Use box stroke, font or RoundCorner properties, or skinparam BoxPadding for space between groups.');
    }
    if (!style) return;
    for (const diagram of family ?? [undefined]) {
      this.recordRoleStyle({ selector: { target: 'box', cascade: 'source-order', ...(diagram && { diagram }) }, style },
        origin, valueLocation);
    }
  }

  /** PlantUML Style “Current Working Model” defines scoped properties.
   * The global header is shared with sheet annotations. Nested class
   * and object header roles reach the first classifier compartment.
   * https://plantuml.com/style-evolution
   * https://plantuml.com/class-diagram */
  private assignClassifierHeadingCss(scopes: readonly string[], field: string, value: string,
    origin: SourceLocation, valueLocation: SourceLocation, dark: boolean): boolean {
    const boxPaint = field === 'linecolor' || field === 'linethickness' || field === 'linestyle';
    if (field !== 'backgroundcolor' && !boxPaint && !fontProperty(field)) return false;
    let diagramFamily: 'classdiagram' | 'objectdiagram' | undefined;
    let owner: 'class' | 'object' | 'map' | undefined;
    let heading = false;
    let stereotype: string | undefined;
    for (const scope of scopes) {
      const name = scope.toLowerCase();
      if (name === 'root' || name === 'element') continue;
      if ((name === 'classdiagram' || name === 'objectdiagram') && !diagramFamily && !owner && !heading) diagramFamily = name;
      else if ((name === 'class' || name === 'object' || name === 'map') && !owner && !heading) owner = name;
      else if (name === 'header' && !heading) heading = true;
      else if (scope.startsWith('.') && stereotype === undefined) stereotype = scope.slice(1);
      else return false;
    }
    if (!owner && !diagramFamily && (this.options.sequence || this.options.timing || this.options.state || this.options.workflowMargin))
      return false;
    if (heading ? boxPaint : !owner || field !== 'backgroundcolor' && !boxPaint) return false;
    const families = diagramFamily ? diagramScopes[diagramFamily]! : [undefined];
    const kinds = diagramFamily === 'objectdiagram' || owner === 'object' || owner === 'map' ? ['object'] as const
      : owner === 'class' || diagramFamily === 'classdiagram' ? boxedClassifierKinds.filter(kind => kind !== 'object') : boxedClassifierKinds;
    const qualified = Boolean(diagramFamily || owner || stereotype);
    const style = field === 'backgroundcolor' || boxPaint ? this.parseFramePaint(field, value, valueLocation)?.style
      : this.readTypography(field, value, origin, false);
    if (style) for (const diagram of families) for (const kind of kinds) {
      const selector = {
        kind, ...(owner === 'map' ? { notation: 'object-map' as const } : kind !== 'object' && { notation: 'classifier-box' as const }),
        ...(diagram && { diagram }), cascade: 'source-order' as const,
        ...(stereotype && { stereotype, stereotypePriority: 'first' as const,
          excludeKinds: ['initial', 'final', 'choice'] }),
      };
      const scheme = dark ? { colorScheme: 'dark' as const } : {};
      if ('text' in style) {
        const rule = this.recordRoleStyle({ ...scheme, selector: { ...selector, target: 'node-header' },
          style: { text: style.text } }, origin, valueLocation);
        if (style.overflow) {
          const prior = this.overflowingFontSizes.get(origin) ?? [];
          this.overflowingFontSizes.set(origin, [...prior, rule]);
        }
      } else if (boxPaint) {
        this.recordRoleStyle({ ...scheme, selector: { ...selector, target: 'node' }, style }, origin, valueLocation);
      } else if (style.background !== undefined) {
        const paint = { ...scheme, style: { background: style.background } };
        const path = this.recordRule(heading
          ? { ...paint, selector: { ...selector, target: 'node-header-fill' } }
          : { ...paint, selector: { ...selector, target: 'node' } }, origin);
        this.map[path + '.style.background'] = valueLocation;
      }
    }
    return qualified || !heading;
  }

  /** PlantUML Style Evolution identifies roles by their surface, and
   * Sequence and Deployment share several shape names. Keep their
   * canonical selectors distinct so a qualified participant pen does
   * not alter a Description stencil with the same role.
   * https://plantuml.com/style-evolution
   * https://plantuml.com/sequence-diagram#declaring-participant
   * https://plantuml.com/deployment-diagram */
  private assignStencilCss(scopes: readonly string[], names: readonly string[], field: string, value: string,
    origin: SourceLocation, valueAt: SourceLocation): boolean {
    if (!fontProperty(field) && !['backgroundcolor', 'linecolor', 'linethickness', 'linestyle', 'roundcorner', 'shadowing'].includes(field))
      return false;
    const shape = descriptionShapes.find(name => names.includes(name));
    const part = shape ?? ['participant', 'state', 'activity', 'diamond', 'partition', 'map'].find(name => names.includes(name));
    if (!part) return false;
    const scope = cssPartScope(scopes, part);
    if (!scope?.explicit || scope.mixed && !scope.stereotypes?.length) return false;

    const font = fontProperty(field) ? this.readTypography(field, value, origin, false) : undefined;
    const cornerRadius = field === 'roundcorner' ? this.readRoundedCorner(value, valueAt) : undefined;
    const shadow = field === 'shadowing' ? this.readShapeShadow(value, valueAt) : undefined;
    const geometry = field === 'roundcorner' ? { cornerRadius } : field === 'shadowing' ? { shadow } : undefined;
    const style = fontProperty(field) ? font && { text: font.text }
      : geometry ?? this.parseFramePaint(field, value, valueAt)?.style;
    if (!style) return true;

    const rules: StyleRule[] = [];
    for (const diagram of scope.families ?? [undefined]) for (const stereotype of scope.stereotypes ?? [undefined]) {
      const common = {
        cascade: 'source-order' as const, ...(diagram && { diagram }),
        ...(stereotype !== undefined && { stereotype, stereotypePriority: 'first' as const }),
      };
      const participant = participantKinds.find(kind => kind === part);
      if (participant && (!diagram || diagram === 'sequence')) rules.push(this.recordRoleStyle({
        selector: { target: 'participant', kind: participant, ...common }, style,
      }, origin, valueAt));
      if (diagram === 'sequence' || part === 'participant') continue;
      const targets = shape ? [{ descriptionShape: shape }] : part === 'map'
        ? [{ kind: 'object', notation: 'object-map' as const }] : part === 'partition'
          ? [{ kind: 'group', workflowScope: 'partition' as const }] : part === 'diamond'
            ? [{ kind: 'decision' }, { kind: 'merge' }] : [{ kind: part === 'activity' ? 'action' : 'state' }];
      for (const target of targets) {
        if (!font) {
          rules.push(this.recordRoleStyle({ selector: { ...common, ...target, target: 'node' }, style }, origin, valueAt));
          continue;
        }
        for (const textPart of ['node-header', 'node-member'] as const) {
          const rule = this.recordRoleStyle({ selector: { ...common, ...target, target: textPart },
            style: { text: font.text } }, origin, valueAt);
          rules.push(rule);
          if (shape) this.descriptionFontRules.add(rule);
        }
      }
    }
    if (font?.overflow) this.overflowingFontSizes.set(origin, rules);
    return true;
  }

  private property(token: string, location: SourceLocation, scopes: readonly string[], declarationColumn: number,
    stylesheet: number, dark = false): void {
    const property = styleProperty.exec(token);
    if (!scopes.length || !property) {
      this.error = /^headcolor\s*:?$/i.test(token)
        ? this.syntax('Malformed style property or missing selector block.', { ...location, column: declarationColumn },
          'Use selector { Property value } or Property: value; inside a block.')
        : this.syntax('Malformed style property or missing selector block.', location);
      return;
    }
    const names = scopes.map(scope => scope.toLowerCase());
    const parents = names.slice(0, -1).filter(scope => scope !== 'root');
    const family = parents.length === 1 && Object.hasOwn(diagramScopes, parents[0]!) ? diagramScopes[parents[0]!] : undefined;
    const key = property[1]!, value = property[2]!;
    const valueLocation = { ...location, column: location.column + property.indices![2]![0] };
    const role = names.at(-1)!;
    const field = key.toLowerCase();
    if (field === 'defaultmonospacedfontname' || field === 'handwritten') {
      this.warning(`Unknown style property ${key} has no effect, matching native acceptance.`,
        { ...location, column: declarationColumn });
      return;
    }
    if (field === 'tabsize') {
      this.warning('CSS TabSize has no native effect. Use global skinparam tabSize or canonical text.tabSize.', location);
      return;
    }
    if (names.includes('timeline')) {
      this.assignTimingRulerCss(cssPartScope(scopes, 'timeline'), field, key, value,
        { ...location, column: declarationColumn }, valueLocation);
      return;
    }
    if (this.options.timing && timingRulerStroke(field) && names.every(name =>
      name === 'root' || name === 'element' || name === 'timingdiagram')) {
      const origin = { ...location, column: declarationColumn };
      const paint = this.parseFramePaint(field, value, origin);
      if (!paint) return;
      const scope = names.includes('timingdiagram') ? 'timing' : undefined;
      this.recordTimingStroke(paint.style, origin, valueLocation, scope);
      if (role !== 'element') this.recordRootFramePaint(paint.style, origin, valueLocation,
        scope ? [scope] : undefined, paint.stopOffsets);
      return;
    }
    if ((this.options.timing || names.includes('timingdiagram')) && this.assignTimingSignalCss(scopes, names, field, key, value,
      { ...location, column: declarationColumn }, valueLocation)) return;
    const iconRole = names.findIndex(scope => /^visibilityicon(?:\.|$)/.test(scope));
    if (iconRole >= 0) {
      const at = { ...location, column: declarationColumn };
      const suffix = names.slice(iconRole + 1);
      const visibility = suffix.length === 1 ? VisibilitySchema.safeParse(suffix[0]).data : undefined;
      const root = names[iconRole] === 'visibilityicon' && (iconRole === 0 || iconRole === 1 && names[0] === 'root');
      if (root && (suffix.length === 0 || visibility) && (field === 'linecolor' || field === 'backgroundcolor'))
        this.recordVisibilityPaint(field, value, at, visibility, dark);
      else this.warning('This visibility icon scope or property has no native paint effect.', at,
        'Use root visibilityIcon LineColor or BackgroundColor, optionally nested by visibility.');
      return;
    }
    if (field === 'packagetitlealignment') {
      this.warnPackageTitleAlignment({ ...location, column: declarationColumn });
      return;
    }
    if (field === 'packagestyle') {
      this.warning('CSS PackageStyle has no native effect. Use unqualified skinparam packageStyle.',
        { ...location, column: declarationColumn });
      return;
    }
    const groupHeader = role === 'header' && parents.at(-1) === 'group';
    if (role === 'group' || role === 'groupheader' || groupHeader) {
      const groupParents = (groupHeader ? parents.slice(0, -1) : parents).filter(scope => scope !== 'element');
      const at = { ...location, column: declarationColumn };
      const scope = groupParents[0];
      if (!scope || groupParents.length === 1 && Object.hasOwn(diagramScopes, scope))
        this.assignGroupCss(role !== 'group', field, value, scope ? diagramScopes[scope] : undefined, at, valueLocation);
      else this.warning(`Style selector ${scopes.join(' ')} has no implemented Group effect.`, at);
      return;
    }
    const referenceParent = role === 'header' && parents.at(-1) === 'reference';
    const frameParents = referenceParent ? parents.slice(0, -1) : parents;
    const frameFamily = frameParents.length === 1 && Object.hasOwn(diagramScopes, frameParents[0]!)
      ? diagramScopes[frameParents[0]!] : undefined;
    if ((!frameParents.length || frameFamily) && (
      role === 'reference' || role === 'referenceheader' || role === 'mainframe' || referenceParent && role === 'header'
    )) {
      this.assignReferenceFrameCss(role, key, value, frameFamily, { ...location, column: declarationColumn }, valueLocation);
      return;
    }
    if (role === 'box' && (!parents.length || family)) {
      this.assignSequenceBoxCss(field, value, family, { ...location, column: declarationColumn }, valueLocation);
      return;
    }
    if (this.assignClassifierHeadingCss(scopes, field, value, { ...location, column: declarationColumn }, valueLocation, dark)) return;
    if (this.compactSymbolCss(names, field, value, { ...location, column: declarationColumn })) return;
    if ((field === 'shadowing' || field === 'roundcorner' || field === 'diagonalcorner') &&
      this.classifierBoxCss(scopes, field, value, { ...location, column: declarationColumn })) return;
    if (field === 'monochrome') {
      this.warning('CSS Monochrome has no native paint effect.', { ...location, column: declarationColumn },
        'Use the global skinparam monochrome true, reverse or false.');
      return;
    }
    if (field === 'actorstyle') {
      this.warning('CSS ActorStyle has no native effect. Use unqualified skinparam actorStyle.',
        { ...location, column: declarationColumn });
      return;
    }
    if (field === 'shape' || field === 'activityshape') {
      this.warning('CSS Shape has no native activity-shape effect.', { ...location, column: declarationColumn },
        'Use skinparam activityShape octagon or roundBox with classic quoted activity arrows.');
      return;
    }
    if (field === 'genericdisplay') {
      this.warning('CSS GenericDisplay has no native effect.', { ...location, column: declarationColumn },
        'Use unqualified skinparam genericDisplay old or new.');
      return;
    }
    if (responseCaptionKey.test(field)) {
      this.warning('CSS ResponseMessageBelowArrow has no native caption effect.', { ...location, column: declarationColumn });
      return;
    }
    if (this.options.sequence && field === 'horizontalalignment' && names.every(name =>
      ['root', 'element', 'sequencediagram', 'arrow'].includes(name))) {
      this.assignMessageAlignment(value, { ...location, column: declarationColumn }, 'css');
      if (role === 'arrow') return;
    }
    const arrowWidthProperty = field === 'maximumwidth' || field === 'wrapwidth' || arrowWidthKey.test(field);
    const arrow = cssPartScope(scopes, 'arrow');
    if (arrowWidthProperty && arrow?.explicit) {
      const origin = { ...location, column: declarationColumn };
      if (field !== 'maximumwidth') {
        this.warning(`Unknown style property ${key} has no effect, matching native acceptance.`, origin);
        return;
      }
      const families = (arrow.families ?? [...graphTypes, 'sequence']).filter(family => family !== 'timing');
      if (!families.length) this.warning('This wrapping declaration has no native effect on the selected text parts.', origin,
        'Use MaximumWidth on class headers/compartments, prose, notes, legends or sequence arrows.');
      else if (!arrow.mixed || arrow.stereotypes?.length) this.recordArrowWidth(value, origin, 'css', families, arrow.stereotypes);
      return;
    }
    if (arrow?.explicit) {
      if (!arrow.mixed || arrow.stereotypes?.length)
        this.assignArrowCss(field, key, value, { ...location, column: declarationColumn }, valueLocation, arrow, stylesheet, dark);
      return;
    }
    const participantRole = participantKinds.find(kind => names.includes(kind));
    if (participantRole && fontProperty(field)) {
      const origin = { ...location, column: declarationColumn };
      const scope = cssPartScope(scopes, participantRole);
      if (scope && !scope.mixed) this.assignParticipantCssTypography(participantRole, field, value, origin, valueLocation, scope);
      else if (names.includes('stereotype'))
        this.warning(`Style selector ${scopes.join(' ')} has no native typography effect in the pinned version.`, origin);
      else this.warning(scope?.mixed ? 'Distinct nested stereotype scopes do not select a joint UML signature.'
        : 'These distinct descendant roles have no joint native UML style signature.', origin);
      return;
    }
    if (this.assignStencilCss(scopes, names, field, value, { ...location, column: declarationColumn }, valueLocation)) return;
    const sequenceRole = names.find((name): name is SequenceCssRole => sequenceCssRoles.some(role => role === name));
    const sequenceScope = sequenceRole && cssPartScope(scopes, sequenceRole);
    if (sequenceRole && sequenceScope && sequenceScope.explicit) {
      const selectors = (sequenceScope.families ?? [undefined]).flatMap(diagram =>
        (sequenceScope.stereotypes ?? [undefined]).map(stereotype => ({
          ...(diagram && { diagram }), ...(stereotype !== undefined && { stereotype, stereotypePriority: 'first' as const }),
        })));
      // The rule starts immediately after its opening brace or prior
      // declaration delimiter. Individual font values keep their own spans.
      const origin = { ...location, column: declarationColumn };
      if (sequenceRole === 'separator') this.assignDividerProperty(field, key, value, origin, valueLocation, selectors, false);
      else this.assignSequenceStrokeRole(sequenceRole, field, key, value, origin, valueLocation, selectors);
      return;
    }
    const noteScope = cssPartScope(scopes, 'note');
    if (noteScope?.explicit) {
      this.assignNoteCss(noteScope, field, key, value, { ...location, column: declarationColumn }, valueLocation);
      return;
    }
    const portScope = cssPartScope(scopes, 'port');
    if (portScope && (this.options.ownedPorts || portScope.explicit)) {
      const origin = { ...location, column: declarationColumn };
      if (portScope.mixed) this.warning('Distinct nested stereotype scopes do not select a joint UML signature.', origin);
      if (portScope.explicit && !portScope.stereotypes?.length && portScope.mixed) return;
      if (portScope.explicit && this.readPortPaint(key, value, origin, valueLocation, portScope, scopes)) return;
      if (portScope.explicit && (field === 'maximumwidth' || field === 'horizontalalignment')) {
        const effect = field === 'maximumwidth' ? 'wrapping' : 'alignment';
        this.warning(`This ${effect} declaration has no native effect on the selected text parts.`, origin);
        return;
      }
      if (fontProperty(field)) {
        if (this.options.ownedPorts || portScope.explicit && field === 'fontname') {
          const parsed = this.readTypography(field, value, origin, false);
          if (!parsed) return;
          this.recordPortText(parsed.text, origin, valueLocation, portScope);
          if (field !== 'fontname' && role === 'root' && (!parents.length || family)) {
            const rules = this.recordAnnotationText('root', parsed.text, origin, valueLocation, family);
            if (parsed.overflow) this.overflowingFontSizes.set(origin, rules);
          } else if (parsed.overflow) {
            this.warning('This overflowing FontSize is unused or replaced before a matching text surface consumes it.', origin);
          }
        }
        if (portScope.explicit || field !== 'fontname') return;
      }
    }
    if (role === 'portin' || role === 'portout' || names.some(name => name.startsWith('port.'))) {
      this.warning(`Style selector ${scopes.join(' ').replaceAll('"', '')} has no implemented effect.`, { ...location, column: declarationColumn });
      return;
    }
    // PlantUML State “Edge Label Style” consumes skin typography for
    // node captions. CSS body fonts still reach State rows and adjacent
    // labels. Preserve the declaration origin separately from its value.
    // https://plantuml.com/state-diagram
    // https://plantuml.com/style-evolution
    const stateBodyFont = this.options.state && (role === 'root' || role === 'element') && fontProperty(field);
    const boxBodyFont = fontProperty(field) && names.some(name => name === 'class' || name === 'object');
    const declaration = field === 'fontname' || stateBodyFont || boxBodyFont
      ? { ...location, column: declarationColumn } : location;
    const body = field === 'fontname' || stateBodyFont || boxBodyFont ? graphCssFontScope(scopes, diagramScopes) : undefined;
    if (body && fontProperty(field)) {
      const parsed = this.readTypography(field, value, declaration, false);
      if (!parsed) return;
      const metadata = body.metadataDefaults ? this.recordAnnotationText('root', parsed.text, declaration, valueLocation, body.family) : [];
      const rules = graphCssTextRules(parsed.text, body);
      if (this.options.state) for (const { selector } of rules) {
        if (selector.target === 'edge') selector.labelPlacement = 'adjacent';
        else if (stateBodyFont && (selector.target === 'node-header' || selector.target === 'node-member'))
          selector.excludeKinds = ['note'];
      }
      if (stateBodyFont) for (const diagram of body.family ?? ['state' as const]) {
        rules.push({ selector: { target: 'note', diagram, cascade: 'source-order' }, style: { text: parsed.text } });
      }
      this.recordGraphText(rules, declaration, valueLocation);
      if (parsed.overflow) this.overflowingFontSizes.set(declaration, [...metadata, ...rules]);
      return;
    }
    if (hyperlinkDecorationProperty(field)) {
      const scope = graphCssFontScope(scopes, diagramScopes);
      const origin = { ...location, column: declarationColumn };
      if (scope?.role === 'class') {
        this.warning(`Style ${key} has no native underline effect on classifier text.`,
          origin, 'Set canonical text decoration on the header or member style.');
        return;
      }
      if (scope && !scope.role && !scope.stereotype) {
        const text = this.readHyperlinkDecoration(field, value, origin);
        if (!text) return;
        // PlantUML Style “Current Working Model” distinguishes document
        // roots from element scopes. Class boxes and Timing signals keep
        // their native underline defaults at these CSS inheritance points.
        // https://plantuml.com/style-evolution
        for (const diagram of scope.family ?? [undefined]) {
          const selector = { cascade: 'source-order' as const, ...(diagram && { diagram }) };
          const style = { text };
          const rules: StyleRule[] = [
            { selector: { ...selector, target: 'edge' }, style },
            { selector: { ...selector, target: 'port' }, style },
            { selector: { ...selector, target: 'message' }, style },
            { selector: { ...selector, target: 'divider' }, style },
            { selector: { ...selector, target: 'delay' }, style },
            { selector: { ...selector, target: 'node-stereotype' }, style },
          ];
          for (const rule of rules) this.recordRoleStyle(rule, origin, valueLocation);
        }
        if (scope.metadataDefaults) this.recordAnnotationText('root', text, origin, valueLocation, scope.family);
        return;
      }
    }
    if (field === 'hyperlinkcolor') {
      const origin = { ...location, column: declarationColumn };
      const scope = graphCssFontScope(scopes, diagramScopes);
      if (scope) {
        const text = this.readHyperlinkText(value, origin, 'css');
        if (!text) return;
        if (scope.role) this.recordGraphText(graphCssTextRules(text, scope), origin, valueLocation);
        else {
          for (const diagram of scope.family ?? [undefined]) {
            const selector = {
              target: 'element' as const, cascade: 'source-order' as const, ...(diagram && { diagram }),
              ...(scope.stereotype && { stereotype: scope.stereotype, stereotypePriority: 'first' as const, stereotypeCase: 'insensitive' as const }),
            };
            this.recordRoleStyle({ selector, style: { text } }, origin, valueLocation);
          }
          if (scope.metadataDefaults) this.recordAnnotationText('root', text, origin, valueLocation, scope.family);
        }
        return;
      }
    }
    if ((role === 'root' && (!parents.length || family)) || annotationRole(role)) {
      if (role !== 'root' && parents.length && (!family || role !== 'legend')) {
        this.warning(`Style ${scopes.join(' ')} ${key} has no metadata effect in this scope.`, location);
        return;
      }
      if (role === 'root' && ['roundcorner', 'diagonalcorner', 'shadowing'].includes(field)) {
        const distance = field === 'shadowing' ? this.readShapeShadow(value, valueLocation) : this.readRoundedCorner(value, valueLocation);
        if (distance !== undefined) {
          const style = field === 'shadowing' ? { shadow: distance } : field === 'roundcorner'
            ? { cornerRadius: distance } : { cornerCut: distance * 2 };
          for (const diagram of (family ?? [...graphTypes, 'sequence'] as const).filter(type => type !== 'timing')) this.recordRoleStyle({
            selector: { target: 'element', cascade: 'source-order', diagram }, style,
          }, declaration, valueLocation);
        }
      } else if (annotationRole(role) && field === 'roundcorner') {
        const cornerRadius = this.readRoundedCorner(value, valueLocation);
        if (cornerRadius !== undefined) for (const diagram of family ?? [undefined])
          this.recordFrame(role, { cornerRadius }, declaration, valueLocation, diagram ? { diagram } : {});
      } else if (field === 'hyperlinkcolor') {
        const origin = { ...location, column: declarationColumn };
        const text = this.readHyperlinkText(value, origin, 'css');
        if (text) this.recordAnnotationText(role, text, origin, valueLocation, family);
      } else if (role !== 'root' && hyperlinkDecorationProperty(field)) {
        const origin = { ...location, column: declarationColumn };
        const text = this.readHyperlinkDecoration(field, value, origin);
        if (text) this.recordAnnotationText(role, text, origin, valueLocation, family);
      } else if (fontProperty(field))
        this.assignAnnotationTypography(role, field, value, declaration, valueLocation, { family });
      else if (field === 'padding' || field === 'margin')
        this.assignAnnotationSpacing(role, field, value, location, valueLocation, family);
      else if (field === 'horizontalalignment') {
        const { text, warning } = annotationAlignment(value);
        if (warning) this.warning(warning, location);
        this.recordAnnotationText(role, text, location, valueLocation, family);
      } else if (field === 'maximumwidth') {
        if (role === 'legend' || role === 'root') {
          const { width, warning } = annotationWidth(value);
          if (warning) this.warning(warning, location);
          this.pendingWidths.push({ width, location, valueLocation, family: this.textRuleScopes(role, family) });
        } else this.warning(`Style ${scopes.join(' ')} ${key} has no annotation wrapping effect. Use MaximumWidth on a legend.`, location);
      } else this.assignAnnotationPaint(role, scopes, key, value, location, valueLocation, family);
      return;
    }
    if (role === 'element' && (!parents.length || family) && elementColorProperties.has(field)) {
      // PlantUML Style Evolution “Available properties”. An element
      // color supplies the common shape and arrow layer. Specific role
      // properties keep their authored order within the style element.
      // https://plantuml.com/style-evolution
      const paint = field === 'fontcolor'
        ? this.readTypography('fontcolor', value, declaration, false)
        : this.parseFramePaint(field, value, location);
      if (!paint) return;
      const style = 'text' in paint ? { text: paint.text } : paint.style;
      for (const diagram of family ?? [undefined]) {
        this.recordRoleStyle({ selector: { target: 'element', cascade: 'source-order', ...(diagram && { diagram }) }, style },
          { ...location, column: declarationColumn }, valueLocation);
      }
      return;
    }
    if (role === 'document' && key.toLowerCase() === 'margin') {
      if (parents.length)
        this.warning(`Style ${scopes.join(' ')} ${key} has no native spacing effect on this role.`, location);
      else this.assignMargin(value, location, valueLocation);
      return;
    }
    if (role !== 'document' || (parents.length && !family)) {
      this.warning(`Style selector ${scopes.join(' ')} has no implemented effect.`, location);
      return;
    }
    if (key.toLowerCase() !== 'backgroundcolor') {
      // Document line properties do not select a global sheet border.
      if (['linecolor', 'linethickness', 'linestyle'].includes(key.toLowerCase())) return;
      const known = ['fontcolor', 'fontname', 'fontstyle', 'fontsize', 'padding'];
      const message = known.includes(key.toLowerCase()) ? `Style property ${key} is unsupported on the document background.`
        : `Unknown style property ${key} has no effect, matching native acceptance.`;
      this.warning(message, location);
      return;
    }
    this.assignBackground(value, false, location, valueLocation, family);
  }

  /** PlantUML Style “Current Working Model” and “Properties that can
   * be styled”. The Timing ruler reads numeric stroke patterns and the
   * first stop of a source stroke gradient. Keep these source values on
   * the ruler even when the canonical model also carries a guide pen.
   * https://plantuml.com/style-evolution */
  private assignTimingRulerCss(scope: PartCssScope | undefined, field: string, name: string, value: string,
    origin: SourceLocation, valueLocation: SourceLocation): void {
    if (!scope || scope.mixed) {
      this.warning('A timeline nested under another element role has no native ruler paint effect.', origin,
        'Use timeline directly or inside timingDiagram, root or element.');
      return;
    }
    let style: Style | undefined;
    let overflow = false;
    if (fontProperty(field)) {
      const typography = this.readTypography(field, value, origin, false);
      if (!typography) return;
      style = { text: typography.text };
      overflow = typography.overflow;
    } else if (field === 'hyperlinkcolor' || hyperlinkDecorationProperty(field)) {
      const text = field === 'hyperlinkcolor' ? this.readHyperlinkText(value, origin, 'css')
        : this.readHyperlinkDecoration(field, value, origin);
      if (!text) return;
      style = { text };
    } else if (timingRulerStroke(field)) {
      if (field === 'linecolor' && /^#?(?:none|transparent)$/i.test(value)) {
        style = { color: '#00000000' };
      } else if (field === 'linecolor' && !/^#?\?/.test(value) && !/[-|/\\]/.test(value) && !colorHex(value)) {
        this.warning('This timeline LineColor uses the native white fallback.', origin,
          'Use a CSS color, two valid gradient stops, none or transparent.');
        style = { color: '#ffffff' };
      } else {
        if (field === 'linestyle' && /^(?:solid|dashed|dotted|bold)$/i.test(value)) {
          if (value.toLowerCase() !== 'solid') this.warning(`Style timeline LineStyle ${value} uses the native solid fallback.`, origin,
            'Use 0 or a numeric dash-gap pair such as 3-6.');
          value = '0';
        }
        const paint = this.parseFramePaint(field, value, origin);
        if (!paint) return;
        style = field === 'linecolor' ? { color: paint.style.color } : paint.style;
      }
    } else {
      this.warning(`Style timeline ${name} has no native ruler paint effect.`, origin,
        'Use LineColor, LineThickness or numeric LineStyle. Use font properties for ruler labels.');
      return;
    }
    const rules: StyleRule[] = [];
    for (const diagram of scope.families ?? [undefined]) for (const stereotype of scope.stereotypes ?? [undefined]) {
      rules.push(this.recordRoleStyle({ selector: { target: 'timeline', cascade: 'source-order',
        ...(diagram && { diagram }), ...(stereotype !== undefined && { stereotype, stereotypePriority: 'first',
          ...(!diagram && { excludeKinds: ['initial', 'final', 'choice'] }) }) }, style }, origin, valueLocation));
    }
    if (overflow) this.overflowingFontSizes.set(origin, rules);
  }

  /** PlantUML Timing, “Applying Colors to specific lines”. A kind
   * narrows a rule to one signal mode. A style qualifier on the diagram
   * can match several signal modes and a note with the same name.
   * Track panels and ruler captions use their own subjects.
   * https://plantuml.com/timing-diagram
   * https://plantuml.com/style-evolution */
  private assignTimingSignalCss(scopes: readonly string[], names: readonly string[], field: string, key: string,
    value: string, origin: SourceLocation, valueLocation: SourceLocation): boolean {
    const mode = timingModes.find(item => names.includes(item));
    const scope = cssPartScope(scopes, mode ?? 'signal', true);
    if (mode && timingModes.filter(item => names.includes(item)).length > 1) {
      this.warning('These distinct descendant roles have no joint native UML style signature.', origin);
      return true;
    }
    if (!scope || scope.explicit && !mode || scope.families && !scope.families.includes('timing')) return false;
    if (!mode && !scope.stereotypes && (!scope.families || !['backgroundcolor', 'fontcolor', 'fontname', 'fontstyle', 'fontsize'].includes(field)))
      return false;
    if (scope.mixed && !scope.stereotypes?.length) {
      this.warning('Distinct nested style qualifiers do not select a joint signal signature.', origin);
      return true;
    }
    let targets: readonly ('signal' | 'track' | 'note' | 'timeline' | 'element' | 'legend')[] = mode ? ['signal'] : ['element'];
    let style: Style | undefined;
    let paintStops: [number, number] | undefined;
    let overflow = false;
    if (fontProperty(field) || field === 'hyperlinkcolor') {
      if (!mode) targets = ['signal', 'track', 'note', 'timeline', 'legend'];
      const parsed = fontProperty(field) ? this.readTypography(field, value, origin, false) : undefined;
      const text = fontProperty(field) ? parsed?.text : this.readHyperlinkText(value, origin, 'css');
      if (text) style = { text };
      overflow = Boolean(parsed?.overflow);
    } else if (field === 'maximumwidth' || field === 'horizontalalignment') {
      if (mode) {
        const effect = field === 'maximumwidth' ? 'wrapping' : 'alignment';
        this.warning(`This ${effect} declaration has no native effect on the selected text parts.`, origin);
        return true;
      }
      targets = ['note', 'legend'];
      const alignment = field === 'horizontalalignment' ? annotationAlignment(value) : undefined;
      const width = field === 'maximumwidth' ? annotationWidth(value) : undefined;
      const warning = alignment?.warning ?? width?.warning;
      if (warning) this.warning(warning, valueLocation);
      style = { text: alignment?.text ?? { wrapWidth: width?.width } };
    } else if (field === 'shadowing') {
      if (mode) {
        this.warning(`Style ${scopes.join(' ')} ${key} has no native shadow effect.`, origin);
        return true;
      }
      targets = ['note'];
      const shadow = this.readShapeShadow(value, valueLocation);
      if (shadow !== undefined) style = { shadow };
    } else {
      const paint = this.parseFramePaint(field, value, origin);
      if (!paint && !this.error) return false;
      style = paint?.style;
      paintStops = paint?.stopOffsets;
    }
    if (!style) return true;
    const rules: StyleRule[] = [];
    for (const stereotype of scope.stereotypes ?? [undefined]) {
      const selector = { cascade: 'source-order' as const, diagram: 'timing' as const,
        ...(mode && { kind: mode }), ...(stereotype && { stereotype }) };
      for (const target of targets) {
        const first = target !== 'legend' && stereotype !== undefined ? { stereotypePriority: 'first' as const } : {};
        rules.push(this.recordRoleStyle({ selector: { target, ...selector, ...first }, style } as StyleRule, origin, valueLocation));
      }
      if (targets.includes('element') && !mode && !names.includes('element')) {
        for (const part of scope.families ? ['legend'] as const : names.includes('root') ? annotationsForRole('root', false) : []) {
          this.recordFrame(part, style, origin, valueLocation, { diagram: 'timing', stereotype }, paintStops);
        }
      }
    }
    if (overflow) this.overflowingFontSizes.set(origin, rules);
    return true;
  }

  private recordTimingStroke(style: FrameStyle, origin: SourceLocation, valueLocation: SourceLocation, diagram?: 'timing'): void {
    const scope = { cascade: 'source-order' as const, ...(diagram && { diagram }) };
    const clearsGradient = style.color !== undefined && style.strokeGradient === undefined && this.rules.some(rule =>
      rule.selector.target === 'element' && (!rule.selector.diagram || rule.selector.diagram === 'timing') &&
      'strokeGradient' in rule.style && rule.style.strokeGradient);
    this.recordRoleStyle({ selector: { target: 'element', ...scope },
      style: clearsGradient ? { ...style, strokeGradient: null } : style }, origin, valueLocation);
    if (!style.strokeGradient) return;
    this.recordRoleStyle({ selector: { target: 'message', ...scope },
      style: { color: style.color, strokeGradient: null, headGradient: style.strokeGradient } }, origin, valueLocation);
    this.recordRoleStyle({ selector: { target: 'timeline', ...scope },
      style: { color: style.color, strokeGradient: null } }, origin, valueLocation);
  }

  private recordRootFramePaint(style: FrameStyle, origin: SourceLocation, valueLocation: SourceLocation,
    family?: readonly DiagramType[], stopOffsets?: [number, number]): void {
    for (const diagram of family ?? [undefined]) for (const target of annotationsForRole('root', Boolean(family))) {
      this.recordFrame(target, style, origin, valueLocation, diagram ? { diagram } : {}, stopOffsets);
    }
  }

  private assignAnnotationPaint(role: AnnotationRole | 'root', scopes: readonly string[], key: string, value: string,
    location: SourceLocation, valueLocation: SourceLocation, family?: readonly DiagramType[]): void {
    const parsed = this.parseFramePaint(key.toLowerCase(), value, location);
    if (!parsed) {
      if (!this.error) this.warning(`Style ${scopes.join(' ')} ${key} has no supported annotation effect.`, location);
      return;
    }
    const roles = annotationsForRole(role, Boolean(family));
    for (const diagram of family ?? [undefined]) {
      const pageBackground = role === 'root' ? parsed.style.background : undefined;
      // In PlantUML 1.2026.8 the scoped Object root selects its boxes.
      // https://plantuml.com/object-diagram
      const objectRoot = role === 'root' && diagram === 'object';
      if (pageBackground !== undefined && !objectRoot)
        this.recordBackground(pageBackground, parsed.stopOffsets, location, valueLocation, [diagram]);
      // A global root background selects the sheet and resets earlier
      // metadata fills. A family root still supplies its own legend fill.
      // PlantUML “Style (or CSS like style)”, Current Working Model.
      // https://plantuml.com/style-evolution
      const clearsFrames = pageBackground !== undefined && !family;
      const style: FrameStyle = clearsFrames ? { background: 'transparent' } : parsed.style;
      for (const target of objectRoot ? [] : roles) this.recordFrame(target, style, location, valueLocation, diagram ? { diagram } : {},
        clearsFrames ? undefined : parsed.stopOffsets);
      // The root selector establishes element paint as well as page
      // and annotation paint. A family root keeps these scopes local.
      // PlantUML Style Evolution, “Current Working Model”.
      // https://plantuml.com/style-evolution
      if (role === 'root' && ['backgroundcolor', 'linecolor', 'linethickness', 'linestyle'].includes(key.toLowerCase())) {
        const selector = { target: 'element' as const, cascade: 'source-order' as const, ...(diagram && { diagram }),
          ...(objectRoot && { kind: 'object' }),
          ...((!diagram || diagram === 'class' || diagram === 'state') && { excludeKinds: ['initial', 'final', 'choice'] }) };
        this.recordRoleStyle({ selector, style: parsed.style }, location, valueLocation);
      }
    }
  }

  private parseFramePaint(key: string, value: string, location: SourceLocation) {
    const parsed = annotationFramePaint(key, value);
    if (!parsed) return;
    if ('error' in parsed) {
      const at = { ...location, column: location.column + (parsed.offset ?? 0) };
      this.error = parsed.error === 'syntax' ? this.syntax(parsed.message, at)
        : withSourceContext({ severity: 'error', code: 'text-unsupported', path: '$', message: parsed.message, location: at,
          hint: 'Use a finite width or a literal stroke color with optional finite dash and gap lengths.' }, this.lines);
      return;
    }
    if (parsed.warning) this.warning(parsed.warning, location);
    return parsed;
  }

  private recordFrame(role: AnnotationRole, paint: FrameStyle, location: SourceLocation, valueLocation: SourceLocation,
    scope: FrameScope, stopOffsets?: [number, number]): void {
    const style = { ...paint };
    const target = `${role}-frame` as const;
    if (style.color !== undefined && style.strokeGradient === undefined && this.rules.some(rule =>
      rule.selector.target === target && (!rule.selector.diagram || !scope.diagram || rule.selector.diagram === scope.diagram)
      && ('stereotype' in rule.selector ? rule.selector.stereotype : undefined) === scope.stereotype
      && 'strokeGradient' in rule.style && rule.style.strokeGradient)) style.strokeGradient = null;
    const path = this.recordRule({ selector: { target, cascade: 'source-order', ...scope }, style }, location);
    for (const field of Object.keys(style)) this.map[`${path}.style.${field}`] = valueLocation;
    const field = style.strokeGradient ? 'strokeGradient' : 'background';
    stopOffsets?.forEach((offset, index) => {
      this.map[`${path}.style.${field}.${index ? 'to' : 'from'}`] = { ...valueLocation, column: valueLocation.column + offset };
    });
  }

  private missingFont(location: SourceLocation): Diagnostic {
    return this.syntax('A font name needs a nonblank family.', location, 'Use a captured family name or the diagram or mono reference.');
  }

  /** PlantUML Skinparam “Font color, name and size” and Style “Properties
   * that can be styled”. Bind the complete authored name after parsing.
   * https://plantuml.com/skinparam
   * https://plantuml.com/style-evolution */
  private readFontName(value: string, location: SourceLocation): string | undefined {
    const token = value.trim();
    const quoted = /^(?:"([^"]*)"|'([^']*)')$/.exec(token);
    const name = quoted ? (quoted[1] ?? quoted[2]!).trim() : token;
    if ((!quoted && /^["']/.test(token)) || !name || /[\x00-\x1f\x7f<>]/.test(name)) {
      this.error = this.missingFont(location);
    } else if (FontNameSchema.safeParse(name).success && name !== '__proto__') {
      return name;
    } else {
      this.error = { ...this.syntax('This source font name cannot be a portable resource.', location,
        'Use a nonreserved family name of at most 200 characters.'), code: 'text-unsupported' };
    }
  }

  private assignLegacySequenceStyle(key: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, qualifier?: string): boolean {
    const note = this.options.sequence ? noteSkinKey.exec(key) : undefined;
    if (note) {
      this.assignLegacyNoteStyle(note[1]!, value, location, valueLocation, qualifier);
      return true;
    }
    if (this.assignLegacyDivider(key, value, location, valueLocation, qualifier)) return true;
    if (this.assignLegacyFramePaint(key, value, location, valueLocation, qualifier)) return true;
    const scope: SequenceRoleScope = { diagram: 'sequence', ...(qualifier !== undefined && { stereotype: qualifier.trim() }) };
    const lifeline = lifelineSkinKey.exec(key);
    if (lifeline) {
      const field = lifeline[2]!;
      if (lifeline[1] && (field === 'bordercolor' || field === 'backgroundcolor')) {
        const role = field === 'bordercolor' ? 'lifeline' : 'activationbox';
        this.assignSequenceStrokeRole(role, field, field, value, location, valueLocation, [scope]);
      } else this.warning(
        `Skinparam ${key} has no native lifeline paint effect in the pinned version. Use CSS lifeLine for strokes or activationBox for execution paints.`, location);
      return true;
    }
    const delay = delaySkinKey.exec(key);
    if (!delay) return false;
    if (delay[1]) this.assignSequenceCaptionStyle('delay', delay[2]!, value, location, valueLocation, [scope], true);
    else this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, location);
    return true;
  }

  /** PlantUML Skinparam, “Nested” and “Font color, name and size”.
   * Direct note parameters share the same role as compact CSS.
   * https://plantuml.com/skinparam */
  private assignLegacyNoteStyle(field: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, qualifier?: string): void {
    let style: NoteStyleRule['style'] | undefined;
    let overflow = false;
    if (fontProperty(field)) {
      const parsed = this.readTypography(field, value, location, true);
      if (parsed) {
        style = { text: parsed.text };
        overflow = Boolean(parsed.overflow);
      }
    } else if (field === 'shadowing') {
      const shadow = this.readShapeShadow(value, valueLocation);
      if (shadow !== undefined) style = { shadow };
    } else style = this.parseFramePaint(field, value, valueLocation)?.style;
    if (!style) return;
    const rule = this.recordRoleStyle({
      selector: { target: 'note', cascade: 'source-order', ...(qualifier && { stereotype: qualifier.trim() }) }, style,
    }, location, valueLocation);
    if (overflow) this.overflowingFontSizes.set(location, [rule]);
  }

  /** PlantUML Skinparam, “Font color, name and size” and “Nested”.
   * A participant face also supplies the stereotype by default. A
   * Sequence block qualifies its members without changing the flat
   * parameter spellings accepted by the native reader. Sequence,
   * “Declaring participant”, lists the silhouette words used here.
   * https://plantuml.com/skinparam
   * https://plantuml.com/sequence-diagram#declaring-participant */
  private assignLegacyParticipantTypography(key: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, qualifier?: string, sequenceScope = false): boolean {
    const match = participantFontKey.exec(key);
    if (!match) return false;
    const role = match[1]!;
    const field = match[2]! as FontProperty;
    const kind = participantKinds.find(kind => kind === role.replace(/stereotype$/, ''));
    const prefixed = role.startsWith('sequence') && role !== 'sequencestereotype';
    // PlantUML 1.2026.8 lists no legacy font parameters for collections.
    if (prefixed || kind === 'collections' || role === 'stereotype' && !sequenceScope) {
      this.warning('Unregistered skinparam ' + key + ' is accepted without an implemented effect.', location);
      return true;
    }
    // Flat and nested stereotype fields share the Sequence caption's
    // legacy coercion. Participant names keep their own default font rules.
    const sequenceStereotype = role === 'sequencestereotype' || role === 'stereotype' && sequenceScope;
    const parsed = sequenceStereotype
      ? this.readLegacyConsumerTypography(field, value, location)
      : this.readTypography(field, value, location, true);
    if (!parsed) return true;
    const common = {
      cascade: 'source-order' as const,
      ...(qualifier !== undefined && { stereotype: qualifier.trim() || qualifier }),
    };
    const scope = { ...common, ...(kind && { kind }),
      ...((sequenceScope || role === 'sequencestereotype') && { diagram: 'sequence' as const }) };
    const style = { text: parsed.text };
    const rules: StyleRule[] = [];
    // Legacy stencil parameters also style description captions. Actor
    // and Database have typed graph forms alongside explicit stencils.
    // PlantUML Deployment, “Declaring element”.
    // https://plantuml.com/deployment-diagram
    if (kind && kind !== 'participant' && !sequenceScope) {
      const target = role === kind ? 'node-header' : 'node-stereotype';
      if (kind === 'actor' || kind === 'database') {
        rules.push(this.recordRoleStyle({ selector: { target, kind, ...common }, style }, location, valueLocation));
        if (target === 'node-header' && field === 'fontsize')
          rules.push(this.recordRoleStyle({ selector: { target: 'node-stereotype', kind, ...common }, style }, location, valueLocation));
      }
      rules.push(this.recordRoleStyle({ selector: { target, descriptionShape: kind, ...common }, style }, location, valueLocation));
      for (const rule of rules) this.descriptionFontRules.add(rule);
    }
    if (role === kind) rules.push(this.recordRoleStyle({ selector: { target: 'participant', ...scope }, style }, location, valueLocation));
    rules.push(this.recordRoleStyle({ selector: { target: 'participant-stereotype', ...scope }, style }, location, valueLocation));
    if (parsed.overflow) this.overflowingFontSizes.set(location, rules);
    return true;
  }

  /** PlantUML Skinparam, “Nested”, and Sequence, “Color a group
   * message” and “Reference”. Use the aliases observed in v1.2026.8.
   * A legacy body paint selects a separate tab default. BorderColor
   * owns both outlines, so apply its stroke to that tab as well.
   * https://plantuml.com/skinparam
   * https://plantuml.com/sequence-diagram */
  private assignLegacyFramePaint(key: string, value: string, origin: SourceLocation,
    valueAt: SourceLocation, qualifier?: string): boolean {
    const match = frameSkinPaint.exec(key);
    if (!match) return false;
    const part = legacyFramePaintParts[key];
    if (!part) {
      this.warning(`Skinparam ${key} has no native auxiliary paint effect in the pinned version.`, origin,
        'Use a documented sequence alias or a CSS group, groupHeader, reference or referenceHeader role.');
      return true;
    }
    const paint = this.parseFramePaint(match[1]!, value, origin);
    if (!paint) return true;
    const group = key.startsWith('sequencegroup');
    const emit = (target: 'frame' | 'frame-tab' | 'reference' | 'reference-tab', style: FrameStyle) =>
      this.recordRoleStyle({ selector: { target, diagram: 'sequence', cascade: 'source-order',
        ...(group && { notation: 'interaction-frame' }), ...(qualifier && { stereotype: qualifier.trim() }) },
        style } as StyleRule, origin, valueAt);
    if (part !== 'tab') emit(group ? 'frame' : 'reference', paint.style);
    emit(group ? 'frame-tab' : 'reference-tab', part === 'body' ? {} : paint.style);
    return true;
  }

  /** PlantUML “Skinparam command” and “Style (or CSS like style)” both
   * style the separator's caption and badge. BackgroundColor also paints
   * the full-width band. Line properties stay on the caption badge.
   * https://plantuml.com/skinparam
   * https://plantuml.com/style-evolution */
  private assignLegacyDivider(key: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, qualifier?: string): boolean {
    const match = dividerSkinKey.exec(key);
    if (!match) return false;
    const field = match[2]!;
    if (!match[1] || field === 'linestyle') {
      this.warning(fontProperty(field) ? `Unregistered skinparam ${key} is accepted without an implemented effect.`
        : `Skinparam ${key} has no native auxiliary paint effect in the pinned version. Use documented sequence aliases or CSS group/groupHeader/reference/referenceHeader/separator roles.`, location);
      return true;
    }
    const scope: SequenceRoleScope = { diagram: 'sequence', ...(qualifier !== undefined && { stereotype: qualifier.trim() }) };
    this.assignDividerProperty(field, field, value, location, valueLocation, [scope], true);
    return true;
  }

  /** PlantUML “Style (or CSS like style)”, Arrow and user-defined
   * targets. The Arrow selector shares scalar paint with relationship
   * lines. Only a message uses end-relative caption alignment.
   * https://plantuml.com/style-evolution */
  private assignArrowCss(field: string, key: string, value: string, origin: SourceLocation, valueLocation: SourceLocation,
    selector: PartCssScope, stylesheet: number, dark: boolean): void {
    const scopes: Omit<StyleSelector, 'target'>[] = (selector.families ?? [undefined]).flatMap(diagram =>
      (selector.stereotypes ?? [undefined]).map(stereotype => ({
        cascade: 'source-order',
        ...(diagram === 'object' ? { diagram: 'class', kind: 'object' } : diagram && { diagram }),
        ...(stereotype !== undefined && {
          stereotype, stereotypePriority: 'first',
          ...(!diagram && { excludeKinds: ['initial', 'final', 'choice'] }),
        }),
      })));
    if (field === 'horizontalalignment') {
      const messageScopes = scopes.filter(scope => !scope.diagram || scope.diagram === 'sequence');
      if (!messageScopes.length) {
        this.warning('This alignment declaration has no native effect on the selected text parts.', origin,
          'Use HorizontalAlignment on prose, participants, notes, sequence arrows, groupHeader, reference or document captions.');
        return;
      }
      const style = this.messageAlignmentStyle(value, origin, 'css');
      for (const scope of messageScopes)
        this.recordRoleStyle({ selector: { target: 'message', ...scope, diagram: 'sequence' }, style }, origin, origin);
      return;
    }
    if (hyperlinkDecorationProperty(field)) {
      const text = this.readHyperlinkDecoration(field, value, origin);
      if (!text) return;
      for (const scope of scopes) {
        this.recordRoleStyle({ selector: { target: 'edge', ...scope }, style: { text } }, origin, valueLocation);
        this.recordRoleStyle({ selector: { target: 'message', ...scope }, style: { text } }, origin, valueLocation);
      }
      return;
    }
    if (fontProperty(field) || field === 'hyperlinkcolor') {
      const typography = field === 'fontstyle' ? annotationFontStyle(value, 'css')
        : field === 'hyperlinkcolor' ? { text: this.readHyperlinkText(value, origin, 'css') }
        : this.readTypography(field, value, origin, false);
      if (!typography?.text) return;
      const overflow = 'overflow' in typography && typography.overflow;
      if (overflow && !this.options.state) {
        this.error = this.syntax('FontSize digits exceed the native signed 32-bit integer range.', origin,
          'Use digits whose concatenated value is at most 2147483647; signs, decimal points and units are removed before this check.');
        return;
      }
      if ('warning' in typography && typography.warning)
        this.warning('This FontStyle value uses native plain fallback or numeric weight clamping. Use bold, italic, plain or an integer weight from 100 through 900; combined role words are plain.',
          origin, 'Use role FontStyle bold, italic, plain or an integer weight from 100 through 900.');
      const style = { text: typography.text };
      const edgeRules: StyleRule[] = [];
      for (const scope of scopes) {
        edgeRules.push(this.recordRoleStyle({ selector: { target: 'edge', labelPlacement: 'adjacent', ...scope }, style }, origin, origin));
        this.recordRoleStyle({ selector: { target: 'message', ...scope }, style }, origin, origin);
      }
      if (overflow) this.overflowingFontSizes.set(origin, edgeRules);
      return;
    }
    if (field === 'headcolor') {
      this.assignArrowHead(value, origin, { ...selector, stylesheet, ...(dark && { colorScheme: 'dark' }) });
      return;
    }
    if (!['linecolor', 'linethickness', 'linestyle'].includes(field)) {
      this.warning(`Unknown style property ${key} has no effect, matching native acceptance.`, origin);
      return;
    }
    const paint = this.readArrowPaint(field, value, origin);
    if (!paint) return;
    for (const scope of scopes) this.recordArrowPaint(scope, paint, origin);
  }

  /** PlantUML “Skinparam command” and “Change arrow color”. Keep
   * legacy declarations in their source order with the stylesheet.
   * The Sequence and Activity names restrict their consumers.
   * https://plantuml.com/skinparam
   * https://plantuml.com/sequence-diagram */
  private assignLegacyArrowColor(key: string, value: string, origin: SourceLocation, stereotype?: string): void {
    const families: readonly (DiagramType | undefined)[] | undefined = key === 'arrowcolor' ? [undefined]
      : key === 'sequencearrowcolor' ? ['sequence'] : key === 'activityarrowcolor' ? diagramScopes.activitydiagram : undefined;
    if (!families || stereotype === '') {
      this.warning(`Unregistered skinparam ${key}${stereotype === '' ? '<<>>' : ''} is accepted without an implemented effect.`, origin);
      return;
    }
    const paint = this.readArrowPaint('linecolor', value, origin);
    if (!paint) return;
    for (const diagram of families) this.recordArrowPaint({
      cascade: 'source-order', ...(diagram && { diagram }),
      ...(stereotype !== undefined && { stereotype: stereotype.trim() }),
    }, paint, origin);
  }

  private assignArrowHead(value: string, origin: SourceLocation, scope: GraphHeadPaintScope, legacyQualified = false): void {
    if (this.options.sequence || this.options.timing) {
      if (scope.colorScheme) return;
      this.warning('Arrow head color has no native effect in this diagram dialect.', origin,
        'Use ArrowHeadColor or CSS HeadColor on graph arrows; sequence and timing use their own line paints.');
    } else if (legacyQualified) {
      this.warning('Stereotype-qualified ArrowHeadColor has no native effect; use the global property or canonical edge headColor.', origin);
    } else {
      this.graphHeadPaint.record(value, origin, scope);
    }
  }

  private readArrowPaint(field: string, value: string, origin: SourceLocation) {
    const parsed = annotationFramePaint(field, value);
    if (!parsed) return;
    if ('error' in parsed) {
      if (parsed.error === 'unsupported' && field === 'linecolor' && /^#?\?/.test(value)) {
        this.error = { ...this.syntax('Conditional stroke colors are admitted by pinned native syntax but fail during rendering.', origin,
          'Use a literal stroke color and conditional FontColor or HyperlinkColor for foreground contrast.'), code: 'text-unsupported' };
        return;
      }
      this.error = this.syntax(parsed.message, origin,
        parsed.error === 'syntax' ? 'Use a CSS color name or a hexadecimal color.' : 'Use a finite stroke width or finite dash and gap lengths.');
      if (parsed.error === 'unsupported') this.error.code = 'text-unsupported';
      return;
    }
    if (parsed.warning) this.warning(parsed.warning, origin, field === 'linecolor'
      ? 'Use two valid colors separated by -, |, / or \\.' : undefined);
    return parsed.style;
  }

  /** PlantUML “Color gradient” defines the four separators. Sequence
   * uses its first stop on the shaft and the gradient on the head.
   * Structural shafts retain both stops.
   * https://plantuml.com/color */
  private recordArrowPaint(scope: Omit<StyleSelector, 'target'>, paint: FrameStyle, origin: SourceLocation): void {
    const style = paint.strokeGradient && this.options.sequence
      ? { ...paint, strokeGradient: null, headGradient: paint.strokeGradient } : paint;
    this.recordRoleStyle({ selector: { target: 'edge', ...scope }, style }, origin, origin);
    this.recordRoleStyle({ selector: { target: 'message', ...scope }, style }, origin, origin);
  }

  private resetScalarArrowDefaults(): void {
    const entries = this.rules.map((rule, index) => ({ rule, path: 'styleRules.' + index }))
      .filter(({ rule }) => rule.selector.target === 'edge' || rule.selector.target === 'message');
    const hasGradient = entries.some(({ rule: { style } }) =>
      ('strokeGradient' in style && style.strokeGradient) || ('headGradient' in style && style.headGradient));
    if (!hasGradient) return;
    for (const { rule, path } of entries) {
      const style = rule.style;
      if (!('color' in style) || style.color === undefined || ('strokeGradient' in style && style.strokeGradient) ||
          ('headGradient' in style && style.headGradient)) continue;
      const clearHead = this.options.sequence && { headGradient: null };
      rule.style = { ...style, strokeGradient: null, ...clearHead };
      const at = this.map[path + '.style.color'] ?? this.map[path]!;
      this.map[path + '.style.strokeGradient'] = at;
      if (clearHead) this.map[path + '.style.headGradient'] = at;
    }
  }

  private recordRoleStyle(rule: StyleRule, location: SourceLocation, valueLocation: SourceLocation): StyleRule {
    const path = this.recordRule(rule, location);
    for (const name of Object.keys(rule.style)) this.map[`${path}.style.${name}`] = location;
    if ('text' in rule.style && rule.style.text) for (const name of Object.keys(rule.style.text))
      this.map[`${path}.style.text.${name}`] = valueLocation;
    return rule;
  }

  private assignSequenceCaptionStyle(target: SequenceCaptionRole, field: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, scopes: readonly SequenceRoleScope[], skin: boolean): boolean {
    if (field === 'maximumwidth') {
      this.warning('This wrapping declaration has no native effect on the selected text parts.', location);
      return true;
    }
    if (!fontProperty(field) && field !== 'horizontalalignment') return false;
    const parsed: { text: TextStyle; overflow?: boolean; warning?: string } | undefined = fontProperty(field)
      ? this.readTypography(field, value, location, skin) : annotationAlignment(value);
    if (parsed) {
      if (parsed.warning) this.warning(parsed.warning, location);
      const rules = scopes.map(scope => this.recordRoleStyle({ selector: { target, cascade: 'source-order', ...scope },
        style: { text: parsed.text } }, location, valueLocation));
      if (parsed.overflow) this.overflowingFontSizes.set(location, rules);
    }
    return true;
  }

  /** PlantUML Style, “Adding user defined style targets (stereotype)”.
   * The participant role paints both caption rows. A nested dot selector
   * ranks by the declaration order of the participant's stereotype labels.
   * https://plantuml.com/style-evolution */
  private assignParticipantCssTypography(kind: Participant['kind'], field: FontProperty, value: string, origin: SourceLocation,
    valueLocation: SourceLocation, scope: PartCssScope): void {
    const parsed = this.readTypography(field, value, origin, false);
    if (!parsed) return;
    const rules: StyleRule[] = [];
    const style = { text: parsed.text };
    const add = (rule: StyleRule) => {
      this.recordRoleStyle(rule, origin, valueLocation);
      rules.push(rule);
      if (!participantFontTarget(rule.selector.target)) this.descriptionFontRules.add(rule);
    };
    for (const diagram of scope.families ?? [undefined]) {
      for (const stereotype of scope.stereotypes ?? [undefined]) {
        const selector = {
          cascade: 'source-order' as const, ...(diagram && { diagram }),
          ...(stereotype !== undefined && { stereotype, stereotypePriority: 'first' as const,
            ...((!diagram || diagram === 'state') && { excludeKinds: ['initial', 'final', 'choice'] }) }),
        };
        // PlantUML Deployment, “Declaring element”, shares shape role
        // names with Sequence. A family wrapper can restrict the
        // signature to Sequence. Elsewhere the same rule supports
        // typed actors/databases and the independent stencil shapes.
        // https://plantuml.com/deployment-diagram
        if (kind !== 'participant' && diagram !== 'sequence') {
          if (kind === 'actor' || kind === 'database') {
            add({ selector: { target: 'node-header', kind, ...selector }, style });
            if (field === 'fontsize') add({ selector: { target: 'node-stereotype', kind, ...selector }, style });
            add({ selector: { target: 'node-member', kind, ...selector }, style });
          }
          add({ selector: { target: 'node-header', descriptionShape: kind, ...selector }, style });
          add({ selector: { target: 'node-member', descriptionShape: kind, ...selector }, style });
        }
        add({ selector: { target: 'participant', kind, ...selector }, style });
        add({ selector: { target: 'participant-stereotype', kind, ...selector }, style });
      }
    }
    if (parsed.overflow) this.overflowingFontSizes.set(origin, rules);
  }

  private namedSequenceStroke(role: SequenceCssRole | 'group' | 'groupHeader', field: string, value: string, location: SourceLocation): string {
    if (field !== 'linestyle' || !/^(?:solid|dashed|dotted|bold)$/i.test(value)) return value;
    if (value.toLowerCase() !== 'solid') this.warning(
      `Style ${role} LineStyle ${value.slice(0, 80)} uses the native solid fallback. Use 0 or a numeric dash-gap pattern.`, location);
    return '0';
  }

  private assignDividerProperty(field: string, key: string, value: string, location: SourceLocation,
    valueLocation: SourceLocation, scopes: readonly SequenceRoleScope[], skin: boolean): void {
    if (this.assignSequenceCaptionStyle('divider', field, value, location, valueLocation, scopes, skin)) return;
    const parsed = this.parseFramePaint(field, this.namedSequenceStroke('separator', field, value, location), location);
    if (!parsed) {
      if (!this.error) this.warning(`Unknown style property ${key} has no effect, matching native acceptance.`, location);
      return;
    }
    for (const scope of scopes) {
      this.recordRoleStyle({ selector: { target: 'divider-frame', cascade: 'source-order', ...scope }, style: parsed.style }, location, valueLocation);
      if (parsed.style.background !== undefined) this.recordRoleStyle({ selector: { target: 'divider-fill', cascade: 'source-order', ...scope },
        style: { background: parsed.style.background } }, location, valueLocation);
    }
  }

  /** PlantUML Sequence, “Style for Solid Lifeline”. A delay's line
   * properties style the paused stem, and the font properties style the
   * centered caption. The legacy Lifeline background styles execution bars.
   * https://plantuml.com/sequence-diagram */
  private assignSequenceStrokeRole(role: Exclude<SequenceCssRole, 'separator'>, field: string, key: string, value: string,
    location: SourceLocation, valueLocation: SourceLocation, scopes: readonly SequenceRoleScope[]): void {
    if (role === 'delay' && this.assignSequenceCaptionStyle('delay', field, value, location, valueLocation, scopes, false)) return;
    const isExecution = role === 'activationbox';
    if ((!isExecution && field === 'backgroundcolor') || fontProperty(field) || field === 'horizontalalignment'
      || (isExecution && (field === 'linethickness' || field === 'linestyle'))) {
      this.warning(`Style ${role} ${key} has no native paint effect in the pinned version.`, location);
      return;
    }
    const parsed = this.parseFramePaint(field, this.namedSequenceStroke(role, field, value, location), location);
    if (!parsed) {
      if (!this.error) this.warning(`Unknown style property ${key} has no effect, matching native acceptance.`, location);
      return;
    }
    const { strokeGradient, ...scalarStroke } = parsed.style;
    // A Lifeline swatch uses the first gradient stop. Activation boxes
    // can paint the full gradient across their area.
    for (const scope of scopes) {
      const selector = { cascade: 'source-order' as const, ...scope };
      const rule: StyleRule = isExecution ? { selector: { ...selector, target: 'execution' }, style: parsed.style }
        : { selector: { ...selector, target: role === 'lifeline' ? 'lifeline' : 'lifeline-delay' }, style: scalarStroke };
      this.recordRoleStyle(rule, location, valueLocation);
    }
  }

  /** PlantUML “Using Hyperlinks”, global styles and skin parameters.
   * CSS scopes paint the inline caption span. Surface contrast uses the
   * same two branches as the ordinary FontColor reader.
   * https://plantuml.com/link#using-global-style
   * https://plantuml.com/color#automatic-font-color */
  private readHyperlinkText(value: string, location: SourceLocation, dialect: 'css' | 'skin'): TextStyle | undefined {
    const color = annotationFontColor(value, dialect);
    if ('error' in color) {
      this.error = this.syntax('Invalid hyperlink color.', location, 'Supply a CSS color or two valid conditional colors.');
      return;
    }
    if (color.warning) this.warning(color.warning.replace(/^This (.+) FontColor /, 'This hyperlink $1 color '), location);
    return { hyperlinkColor: color.color };
  }

  /** PlantUML Style “Properties that can be styled” describes numeric
   * LineStyle values. PlantUML 1.2026.8 also applies the numeric pattern
   * to a link underline. A zero first length restores a solid stroke.
   * https://plantuml.com/style-evolution
   * https://plantuml.com/link */
  private readHyperlinkDecoration(
    property: HyperlinkDecorationProperty, value: string, location: SourceLocation,
  ): TextStyle | undefined {
    if (property === 'hyperlinkunderlinestyle') {
      const parsed = numericStrokePattern(value, 'HyperlinkUnderlineStyle');
      if ('error' in parsed) {
        this.error = { ...this.syntax(parsed.message, location, 'Use finite dash and gap lengths.'), code: 'text-unsupported' };
        return;
      }
      if (parsed.warning) this.warning(parsed.warning, location);
      return { hyperlinkDash: parsed.style.dash ?? [] };
    }
    const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
    if (!decimal.test(value)) {
      this.warning('HyperlinkUnderlineThickness uses the native zero fallback.', location);
      return { hyperlinkUnderline: 0 };
    }
    const thickness = Math.abs(Number(value));
    const checked = HyperlinkUnderlineSchema.safeParse(thickness);
    if (!checked.success) {
      this.error = { ...this.syntax('Hyperlink underline thickness exceeds the supported range.', location,
        'Use a finite thickness from 0 through 20.'), code: 'text-unsupported' };
      return;
    }
    return { hyperlinkUnderline: thickness };
  }

  private readTypography(property: FontProperty, value: string, location: SourceLocation, skin: boolean):
    { text: TextStyle; overflow: boolean } | undefined {
    let text: TextStyle;
    let overflow = false;
    if (property === 'fontname') {
      const name = this.readFontName(value, location);
      if (name === undefined) return;
      text = { font: name };
    } else if (property === 'fontcolor') {
      const parsed = annotationFontColor(value, skin ? 'skin' : 'css');
      if ('error' in parsed) {
        this.error = this.syntax(parsed.error, location, 'Use a literal color or #?LIGHT:DARK with two valid colors.');
        return;
      }
      if (parsed.warning) this.warning(parsed.warning, location);
      text = { color: parsed.color };
    } else if (property === 'fontstyle') {
      const parsed = annotationFontStyle(value, skin ? 'skin' : 'css');
      if (parsed.warning) this.warning(parsed.warning, location);
      text = parsed.text;
    } else {
      const parsed = annotationFontSize(value);
      if (parsed.warning) this.warning(parsed.warning, location);
      overflow = parsed.overflow ?? false;
      text = parsed.text;
    }
    return { text, overflow };
  }

  /** PlantUML Activity “Swimlanes”, “Grouping or partition” and
   * “Condition Style” give lane, partition and predicate captions
   * distinct roles. The legacy aliases select the same heading
   * surfaces as canonical text. Guard labels stay on ControlFlows.
   * PlantUML Object “Adding fields” uses the ordinary Object heading
   * and slot fonts for both legacy aliases. The classifier-box selector
   * leaves rich Map and JSON panels on their independent text roles.
   * https://plantuml.com/activity-diagram-beta
   * https://plantuml.com/object-diagram
   * https://plantuml.com/skinparam */
  private assignLegacyCaptionFont(key: string, value: string, origin: SourceLocation,
    valueLocation: SourceLocation, stereotype?: string): void {
    const property = key.slice(key.lastIndexOf('font'));
    if (!fontProperty(property)) return;
    if (key.startsWith('swimlanefont')) {
      this.warning(`Unregistered skinparam ${key} is accepted without an implemented effect.`, origin);
      return;
    }
    const parsed = this.readLegacyConsumerTypography(property, value, origin);
    if (!parsed) return;
    const object = key.startsWith('object');
    if (!object && !this.options.workflowMargin) {
      this.warning('This workflow presentation declaration has no native effect outside modern Activity source.', origin);
      return;
    }
    const scopes = object ? (['node-header', 'node-member'] as const)
      .map(target => ({ target, kind: 'object', notation: 'classifier-box' as const }))
      : key.startsWith('activitydiamond') ? ['decision', 'merge'].map(kind => ({ target: 'node-header' as const, kind }))
        : [{ target: 'node-header' as const, workflowScope: key.startsWith('partition') ? 'partition' as const : 'lane' as const }];
    const rules = scopes.map(scope => this.recordRoleStyle({ selector: { ...scope,
      ...(stereotype !== undefined && { stereotype }), cascade: 'source-order' }, style: { text: parsed.text } }, origin, valueLocation));
    if (parsed.overflow) this.overflowingFontSizes.set(origin, rules);
  }

  private readLegacyConsumerTypography(property: FontProperty, value: string, origin: SourceLocation):
    { text: TextStyle; overflow?: boolean } | undefined {
    if (property === 'fontsize') {
      const size = annotationFontSize(value);
      if (size.warning) this.warning(/[0-9]/.test(value)
        ? 'FontSize concatenates ASCII digits; signs, decimal points, quotes and units are discarded.' : size.warning, origin);
      return size;
    }
    if (property === 'fontstyle') {
      const style = annotationFontStyle(value, 'skin');
      if (style.warning) this.warning('This FontStyle value uses native plain fallback or numeric weight clamping. Use bold, italic, plain or an integer weight from 100 through 900; combined role words are plain.', origin);
      return style;
    }
    return this.readTypography(property, value, origin, true);
  }

  /** PlantUML Skinparam “Font color, name and size”. A workflow-wide
   * size participates in the ordinary source-order cascade. Apply the
   * signed integer range to the active global setting, including sheets
   * whose start and stop nodes carry no caption.
   * https://plantuml.com/skinparam */
  private assignWorkflowDefaultSize(value: string, origin: SourceLocation, valueLocation: SourceLocation,
    stereotype?: string): void {
    const parsed = this.readLegacyConsumerTypography('fontsize', value, origin)!;
    const rules = workflowDefaultSizeParts.map(target => this.recordRoleStyle({
      selector: { target, ...(stereotype !== undefined && { stereotype }), cascade: 'source-order' },
      style: { text: parsed.text },
    } as StyleRule, origin, valueLocation));
    if (stereotype === undefined) this.workflowDefaultSizeRule = rules[0];
    if (parsed.overflow) this.overflowingFontSizes.set(origin, rules);
  }

  private assignDefaultSize(value: string, origin: SourceLocation, valueLocation: SourceLocation, stereotype?: string): void {
    if (this.options.sequence) {
      this.assignSequenceDefaultSize(value, origin, valueLocation, stereotype);
      return;
    }
    if (this.options.timing) {
      this.assignTimingDefaultSize(value, origin, valueLocation, stereotype);
      return;
    }
    const diagram = this.options.graphFontSize;
    if (!diagram) {
      this.assignWorkflowDefaultSize(value, origin, valueLocation, stereotype);
      return;
    }
    const parsed = this.readLegacyConsumerTypography('fontsize', value, origin)!;
    const scope = { diagram, cascade: 'source-order' as const,
      ...(stereotype !== undefined && { stereotype, stereotypeCase: 'insensitive' as const }) };
    const rules = (['node-header', 'node-member', 'qualifier', 'edge', 'port', 'note'] as const).map(target =>
      this.recordRoleStyle({ selector: { target, ...scope }, style: { text: parsed.text } } as StyleRule, origin, valueLocation));
    // Description stencils use the ordinary normalized size for their
    // stereotype as well as the name. A mixed sheet can have this
    // consumer and the raw boxed-classifier fallback on the same line.
    // PlantUML 1.2026.8, “Declaring element” in Deployment.
    // https://plantuml.com/deployment-diagram
    rules.push(this.recordRoleStyle({
      selector: { target: 'node-stereotype', excludeKinds: [...boxedClassifierKinds], ...scope },
      style: { text: parsed.text },
    }, origin, valueLocation));
    if (stereotype === undefined) {
      // PlantUML Skinparam, “Font color, name and size”. In 1.2026.8 the
      // classifier stereotype reads the raw unsigned value. Ordinary
      // captions concatenate digits, so -23 means 23 there and 12 here.
      // The qualified form changes ordinary captions only.
      // https://plantuml.com/skinparam
      const unsigned = /^\d+$/.test(value);
      this.classifierDefaultSizes.push({ origin, rawOverflow: unsigned && parsed.overflow === true });
      const size = unsigned && !parsed.overflow ? parsed.text.size! : 12;
      // The canonical Object fallback also reaches the data table view
      // of an Object. PlantUML Object, “Map table”, describes that view.
      // https://plantuml.com/object-diagram
      for (const kind of boxedClassifierKinds) this.recordRoleStyle({
        selector: { target: 'node-stereotype', kind, ...(kind !== 'object' && { notation: 'classifier-box' as const }), ...scope },
        style: { text: { size } },
      }, origin, valueLocation);
    }
    if (!parsed.overflow) return;
    this.graphSizeErrors.add(origin);
    this.overflowingFontSizes.set(origin, rules);
  }

  /** PlantUML Skinparam, “Font color, name and size”, and Sequence,
   * “Mainframe”. In 1.2026.8 the legacy size reaches the interaction
   * body. Document annotations and the outer mainframe have their own
   * caption sizes, even when the compact body contains a nested frame.
   * https://plantuml.com/skinparam
   * https://plantuml.com/sequence-diagram */
  private assignSequenceDefaultSize(value: string, origin: SourceLocation, valueLocation: SourceLocation, stereotype?: string): void {
    const { text, overflow } = this.readLegacyConsumerTypography('fontsize', value, origin)!;
    const scope = { cascade: 'source-order' as const, diagram: 'sequence' as const,
      ...(stereotype !== undefined && { stereotype, stereotypeCase: 'insensitive' as const }) };
    const rules = sequenceDefaultSizeParts.map(target => this.recordRoleStyle({
      selector: { target, ...scope, ...((target === 'frame-header' || target === 'frame-label') && { excludeKinds: ['mainframe'] }) },
      style: { text },
    } as StyleRule, origin, valueLocation));
    if (!overflow) return;
    this.sequenceDefaultSizeErrors.add(origin);
    this.overflowingFontSizes.set(origin, rules);
  }

  /** PlantUML Timing, “Applying Colors to specific lines” and “Using
   * notes”. Signal and note qualifiers keep their authored spelling.
   * The track heading and ruler have their own text consumers.
   * https://plantuml.com/timing-diagram */
  private assignTimingDefaultSize(value: string, origin: SourceLocation, valueLocation: SourceLocation, stereotype?: string): void {
    const { text, overflow } = this.readLegacyConsumerTypography('fontsize', value, origin)!;
    const scope = { cascade: 'source-order' as const, diagram: 'timing' as const, ...(stereotype !== undefined && { stereotype }) };
    const rules = timingDefaultSizeParts.map(target => this.recordRoleStyle({
      selector: { target, ...scope }, style: { text },
    } as StyleRule, origin, valueLocation));
    if (!overflow) return;
    this.timingDefaultSizeErrors.add(origin);
    this.overflowingFontSizes.set(origin, rules);
  }

  private assignClassRoleSize(key: string, value: string, origin: SourceLocation, valueLocation: SourceLocation, stereotype?: string): void {
    const { text, overflow } = this.readLegacyConsumerTypography('fontsize', value, origin)!;
    const rules = graphClassSizeRules(key, text, stereotype);
    for (const rule of rules) this.recordRoleStyle(rule, origin, valueLocation);
    if (!overflow) return;
    this.graphSizeErrors.add(origin);
    this.overflowingFontSizes.set(origin, rules);
  }

  private assignAnnotationTypography(target: AnnotationRole | 'root', property: FontProperty,
    value: string, location: SourceLocation, valueLocation: SourceLocation,
    { family, skin = false, stereotype }: { family?: readonly DiagramType[]; skin?: boolean; stereotype?: string }): void {
    const parsed = this.readTypography(property, value, location, skin);
    if (!parsed) return;
    const generated = this.recordAnnotationText(target, parsed.text, location, valueLocation, family, stereotype);
    if (parsed.overflow) this.overflowingFontSizes.set(location, generated);
  }

  /** PlantUML style, “Current Working Model” and “Properties that can
   * be styled”. Qualifiers match the note's presentation identity. Keep
   * ordered role rules separate from inline ink and from UML stereotypes.
   * https://plantuml.com/style-evolution#7cd6128ffaad52c3
   * https://plantuml.com/style-evolution#faebbd3c7bf835b5 */
  private assignNoteCss(scope: PartCssScope, field: string, name: string, value: string,
    origin: SourceLocation, valueLocation: SourceLocation): void {
    if (scope.mixed && !scope.stereotypes?.length) {
      this.warning('Distinct nested style qualifiers do not select a joint note signature.', origin);
      return;
    }
    let style: NoteStyleRule['style'];
    if (field === 'maximumwidth') {
      const { width, warning } = annotationWidth(value);
      if (warning) this.warning(warning, valueLocation);
      style = { text: { wrapWidth: width } };
    } else if (field === 'horizontalalignment') {
      const { text, warning } = annotationAlignment(value);
      if (warning) this.warning(warning, valueLocation);
      style = { text };
    } else if (fontProperty(field)) {
      const parsed = this.readTypography(field, value, origin, false);
      if (!parsed) return;
      style = { text: parsed.text };
    } else if (field === 'roundcorner') {
      const cornerRadius = this.readRoundedCorner(value, valueLocation);
      if (cornerRadius === undefined) return;
      style = { cornerRadius };
    } else {
      const parsed = this.parseFramePaint(field, value, valueLocation);
      if (!parsed) {
        if (!this.error) this.warning(`Note style property ${name} has no implemented effect.`, origin);
        return;
      }
      style = parsed.style;
    }
    for (const diagram of scope.families ?? [undefined]) {
      for (const stereotype of scope.stereotypes ?? [undefined]) {
        const selector: NoteStyleRule['selector'] = {
          target: 'note', cascade: 'source-order',
          ...(stereotype && { stereotypePriority: 'first', stereotype }),
          ...(diagram ? { diagram } : !this.options.sequence && stereotype && field !== 'maximumwidth'
            ? { excludeKinds: ['initial', 'final', 'choice'] } : {}),
        };
        this.recordRoleStyle({ selector, style }, origin, valueLocation);
      }
    }
  }

  private recordPortText(text: TextStyle, location: SourceLocation, valueLocation: SourceLocation, scope: PartCssScope): void {
    for (const selector of portSelectors(scope)) {
      const path = this.recordRule({ selector, style: { text } }, location);
      this.map[`${path}.style.text`] = location;
      for (const field of Object.keys(text)) this.map[`${path}.style.text.${field}`] = valueLocation;
    }
  }

  /** PlantUML Style “Available properties” and Colors “Color gradient”.
   * The port role applies independent paint to all three port declarations.
   * The native outline width and dash stay fixed by the port glyph.
   * https://plantuml.com/style-evolution
   * https://plantuml.com/color */
  private readPortPaint(key: string, value: string, origin: SourceLocation, valueLocation: SourceLocation,
    scope: PartCssScope, scopes: readonly string[]): boolean {
    const field = key.toLowerCase();
    if (field === 'linethickness' || field === 'linestyle') {
      this.warning(`Port ${key} has no native effect.`, origin);
      return true;
    }
    if (field === 'shadowing' || field === 'roundcorner') {
      const effect = field === 'shadowing' ? 'shadow' : 'corner';
      this.warning(`Style ${scopes.join(' ').replaceAll('"', '')} ${key} has no native ${effect} effect.`, origin);
      return true;
    }
    if (field !== 'backgroundcolor' && field !== 'linecolor') return false;
    if (field === 'linecolor' && /^#?\?/.test(value)) {
      this.error = {
        ...this.syntax('Conditional stroke colors are admitted by pinned native syntax but fail during rendering.', origin),
        code: 'text-unsupported',
      };
      return true;
    }
    const parsed = this.parseFramePaint(field, value, origin);
    if (!parsed || !this.options.ownedPorts) return true;
    for (const selector of portSelectors(scope)) {
      const style = { ...parsed.style };
      if (style.color && !style.strokeGradient && this.rules.some(rule => rule.selector.target === 'port'
        && (!rule.selector.diagram || !selector.diagram || rule.selector.diagram === selector.diagram)
        && (rule.selector.stereotype === undefined || rule.selector.stereotype === selector.stereotype)
        && 'strokeGradient' in rule.style && rule.style.strokeGradient)) style.strokeGradient = null;
      const path = this.recordRule({ selector, style }, origin);
      for (const key of Object.keys(style)) this.map[`${path}.style.${key}`] = origin;
      const field = style.strokeGradient ? 'strokeGradient' : 'background';
      parsed.stopOffsets?.forEach((offset, index) => {
        this.map[`${path}.style.${field}.${index ? 'to' : 'from'}`] = { ...valueLocation, column: valueLocation.column + offset };
      });
    }
    return true;
  }

  /** Source CSS includes case variants that occur on the authored ports.
   * Preserve the literal key and enable folding only for a declared
   * spelling that would otherwise miss. Quoted padding remains literal.
   * https://plantuml.com/style-evolution */
  bindPortStereotypeCase(nodes: readonly DiagramNode[]): void {
    const names = nodes.flatMap(node => node.ports?.flatMap(port => port.stereotypes?.map(
      label => typeof label === 'string' ? label : label.name) ?? [port.stereotype]) ?? []);
    this.bindStereotypeCase(this.rules.filter(rule => rule.selector.target === 'port'), names);
  }

  bindGraphTypography(nodes: readonly DiagramNode[], edges: readonly DiagramEdge[]): void {
    this.graphNodes = nodes;
    this.graphEdges = edges;
    const rules = this.rules.filter(rule => participantFontTarget(rule.selector.target) || this.descriptionFontRules.has(rule));
    if (rules.length) this.bindStereotypeCase(rules, nodes.flatMap(nodeStereotypes));
  }

  private bindStereotypeCase(rules: readonly StyleRule[], names: readonly (string | undefined)[]): void {
    const variants = new Map<string, Set<string>>();
    for (const name of names) if (name !== undefined) {
      const folded = name.toLowerCase();
      const spellings = variants.get(folded) ?? new Set<string>();
      spellings.add(name);
      variants.set(folded, spellings);
    }
    for (const rule of rules) {
      const selector: StyleSelector = rule.selector;
      const name = selector.stereotype;
      if (name === undefined) continue;
      const spellings = variants.get(name.toLowerCase());
      if (spellings && (spellings.size !== 1 || !spellings.has(name))) selector.stereotypeCase = 'insensitive';
    }
  }

  finishParticipantTypography(participants: readonly Participant[], showStereotypes: boolean,
    events: readonly SequenceEventInput[], titledBoxes: boolean): void {
    const participantRules = this.rules.filter(rule => participantFontTarget(rule.selector.target));
    if (!participantRules.length) return;
    const subjects = participants.map(participant => ({ participant,
      names: participant.stereotypes?.map(label => typeof label === 'string' ? label : label.name) ?? [],
    }));
    this.bindStereotypeCase([...participantRules, ...this.descriptionFontRules], subjects.flatMap(({ names }) => names));
    const overflow = [...this.overflowingFontSizes].filter(([, rules]) =>
      rules.some(rule => participantFontTarget(rule.selector.target)));
    if (!overflow.length) return;
    const candidates = this.fontSizeRules('sequence');
    const active = new Set<StyleRule>();
    // A size overflow reaches the renderer only through the winning
    // size on a visible caption. Reuse the same specificity and order.
    for (const { participant, names } of subjects) {
      const matched = matchingStyleRules(candidates, { id: participant.id, kind: participant.kind, stereotypes: names });
      const header = matched.filter(rule => rule.selector.target === 'element' || rule.selector.target === 'participant').at(-1);
      if (header && participant.header !== '' && participant.style?.text?.size === undefined) active.add(header);
      if (!showStereotypes || !names.length || participant.stereotypeTextStyle?.size !== undefined ||
        participant.style?.text?.size !== undefined) continue;
      const stereotype = matched.filter(rule => rule.selector.target === 'participant-stereotype').at(-1) ?? header;
      if (stereotype) active.add(stereotype);
    }
    if (this.sequenceDefaultSizeErrors.size) this.selectSequenceBodyFontSizes(events, titledBoxes, candidates, active);
    for (const [location, rules] of overflow) {
      if (rules.some(rule => active.has(rule))) {
        this.error = this.syntax('FontSize digits exceed the native signed 32-bit integer range.', location,
          this.sequenceDefaultSizeErrors.has(location)
            ? 'Use digits whose concatenated value is at most 2147483647; signs, decimal points and units are removed before this check.'
            : 'Use digits whose concatenated value is at most 2147483647.');
        return;
      }
      this.warning('This overflowing FontSize is unused or replaced before a matching text surface consumes it.', location);
    }
  }

  private selectSequenceBodyFontSizes(events: readonly SequenceEventInput[], titledBoxes: boolean,
    candidates: readonly StyleRule[], active: Set<StyleRule>): void {
    const read = (target: StyleSelector['target'], subject: Parameters<typeof matchingStyleRules>[1] = {}) => {
      const matches = candidates.filter(rule => rule.selector.target === target);
      const winning = matchingStyleRules(matches, subject).at(-1);
      if (winning) active.add(winning);
    };
    if (titledBoxes) read('box');
    const visit = (rows: readonly SequenceEventInput[]) => {
      for (const row of rows) {
        if (row.type === 'message') {
          if (row.label && row.style?.text?.size === undefined && !row.style?.hidden)
            read('message', { id: row.id, kind: row.kind ?? 'sync', stereotypes: row.styleClasses, styleClasses: row.styleClasses });
        } else if (row.type === 'note') {
          if (row.label && row.style?.text?.size === undefined)
            read('note', { noteShape: row.shape ?? 'folded', stereotypes: row.styleClasses, styleClasses: row.styleClasses });
        } else if (row.type === 'reference') {
          if (row.style?.text?.size !== undefined) continue;
          if (row.headerStyle?.text?.size === undefined) read('reference-header');
          if (row.label && row.labelTextStyle?.size === undefined) read('reference-label');
        } else if (row.type === 'divider' || row.type === 'delay' || row.type === 'section') {
          if (row.label && row.style?.text?.size === undefined)
            read(row.type === 'section' ? 'operand' : row.type, row.type === 'section' ? { kind: 'section' } : {});
        } else if (row.type === 'group' || row.type === 'fragment') {
          const subject = { kind: row.type === 'group' ? 'group' : row.operator,
            notation: row.type === 'group' && row.notation ? row.notation : 'interaction-frame' } as const;
          if (row.style?.text?.size === undefined) {
            if (row.headerStyle?.text?.size === undefined) read('frame-header', subject);
            if (row.label && row.labelTextStyle?.size === undefined) read('frame-label', subject);
          }
          if (row.type === 'group') visit(row.events);
          else for (const operand of row.operands) {
            if (operand.guard && operand.style?.text?.size === undefined) read('operand', subject);
            visit(operand.events);
          }
        }
      }
    };
    visit(events);
  }

  private fontSizeRules(type: DiagramType): StyleRule[] {
    return this.rules.filter(rule => (!rule.selector.diagram || rule.selector.diagram === type)
      && rule.colorScheme !== 'dark' && 'text' in rule.style && rule.style.text?.size !== undefined)
      .sort((first, second) => styleSpecificity(first.selector) - styleSpecificity(second.selector));
  }

  private textRuleScopes(role: AnnotationRole | 'root', family: readonly DiagramType[] | undefined): readonly DiagramType[] | undefined {
    // A scoped root reaches its legend through both family and root
    // selectors. Preserve each emitted source-ordered text rule.
    return role === 'root' && family ? family.flatMap(family => [family, family]) : family;
  }

  private recordAnnotationText(role: AnnotationRole | 'root', text: TextStyle, location: SourceLocation,
    valueLocation: SourceLocation, family?: readonly DiagramType[], stereotype?: string): StyleRule[] {
    const generated = [];
    for (const diagram of this.textRuleScopes(role, family) ?? [undefined]) {
      for (const target of annotationsForRole(role, Boolean(family))) {
        const rule: StyleRule = { selector: { target, cascade: 'source-order', ...(diagram && { diagram }),
          ...(stereotype !== undefined && { stereotype }) }, style: { text } };
        const path = this.recordRule(rule, location);
        generated.push(rule);
        this.map[`${path}.style.text`] = valueLocation;
        for (const field of Object.keys(text)) this.map[`${path}.style.text.${field}`] = valueLocation;
      }
    }
    return generated;
  }

  /** Native FontSize overflow matters when a present, unqualified
   * caption reads the winning rule. */
  private checkFontSizes(type: DiagramType, annotations: Pick<DiagramInput, AnnotationRole>,
    arrangedLanes: string[], graphNodes: readonly ShadowNode[]): void {
    if (!this.overflowingFontSizes.size) return;
    if (this.graphSizeErrors.size) {
      // A raw overflow may be consumed when the classifier is created.
      // Later declarations still replace it for the final text cascade.
      for (const [index, node] of (this.graphNodes ?? []).entries()) {
        if (node.kind === 'object' || nodeNotation(node) !== 'classifier-box') continue;
        const line = this.map[`nodes.${index}`]?.line;
        if (line === undefined) continue;
        const active = this.classifierDefaultSizes.filter(setting => setting.origin.line <= line).at(-1);
        if (!active?.rawOverflow) continue;
        this.error = this.syntax('defaultFontSize exceeds the native integer range when this classifier is created.', active.origin,
          'Use an unsigned integer at most 2147483647 before declaring the classifier; later font overrides cannot repair its creation-time value.');
        return;
      }
    }
    const targets: StyleSelector['target'][] = annotationRoles.filter(role => annotations[role]);
    if (type === 'sequence') targets.push(...this.sequenceCaptions);
    if (this.timingCaptions && this.timingCaptions.timeAxis !== 'hidden') targets.push('timeline');
    const selected = new Set(targets.map(role => this.rules.filter(rule =>
      rule.selector.target === role && (!rule.selector.diagram || rule.selector.diagram === type)
      && (!('stereotype' in rule.selector) || rule.selector.stereotype === undefined)
      && 'text' in rule.style && rule.style.text?.size !== undefined).at(-1)));
    if (this.workflowDefaultSizeRule) selected.add(this.workflowDefaultSizeRule);
    if (this.graphSizeErrors.size) this.selectGraphFontSizeConsumers(type, selected);
    if (this.timingDefaultSizeErrors.size && this.timingCaptions) this.selectTimingFontSizes(this.timingCaptions, selected);
    if (this.stateTransitions?.length) {
      const candidates = this.fontSizeRules(type).filter(rule => rule.selector.target === 'edge');
      for (const edge of this.stateTransitions) {
        if (!(edge.trigger || edge.guard || edge.effect || edge.label) || edge.style?.hidden || edge.style?.text?.size !== undefined) continue;
        selected.add(matchingStyleRules(candidates, { id: edge.id, kind: edge.kind,
          labelPlacement: edge.labelPlacement, stereotypes: edge.styleClasses, styleClasses: edge.styleClasses }).at(-1));
      }
    }
    if ((this.descriptionFontRules.size || type === 'state') && this.graphNodes) {
      const candidates = this.fontSizeRules(type);
      for (const node of this.graphNodes) {
        const stereotypes = nodeStereotypes(node);
        const matching = matchingStyleRules(candidates, { id: node.id, kind: node.kind,
          descriptionShape: descriptionShapeOf(node), stereotypes });
        const general = matching.filter(rule => rule.selector.target === 'element' || rule.selector.target === 'node').at(-1);
        if (node.style?.text?.size === undefined && node.headerTextStyle?.size === undefined)
          selected.add(matching.filter(rule => rule.selector.target === 'node-header').at(-1) ?? general);
        if (stereotypes.some(Boolean) && node.style?.text?.size === undefined && node.stereotypeTextStyle?.size === undefined)
          selected.add(matching.filter(rule => rule.selector.target === 'node-stereotype').at(-1) ?? general);
      }
    }
    if (this.options.workflowMargin && (type === 'activity' || type === 'flowchart')) {
      const diagram = { type, swimlanes: arrangedLanes };
      const candidates = this.fontSizeRules(type).filter(rule => rule.selector.target === 'node-header');
      for (const node of graphNodes) {
        const scope = workflowBoundaryScope(diagram, node);
        const condition = (node.kind === 'decision' || node.kind === 'merge') && node.label !== '';
        if ((!scope && !condition) || (scope === 'lane' && arrangedLanes.length < 2)) continue;
        selected.add(matchingGraphTextRules(candidates, node, node, scope).at(-1));
      }
    }
    const objectFontRules = this.fontSizeRules(type).filter(({ selector }) =>
      selector.target === 'node-header' || selector.target === 'node-member');
    for (const node of this.graphNodes ?? []) {
      if (node.kind !== 'object' || node.objectNotation !== undefined) continue;
      const matching = matchingGraphTextRules(objectFontRules, node, node);
      if (node.headerTextStyle?.size === undefined && node.style?.text?.size === undefined)
        selected.add(matching.filter(rule => rule.selector.target === 'node-header').at(-1));
      if (node.attributes.length && node.memberTextStyle?.size === undefined && node.style?.text?.size === undefined)
        selected.add(matching.filter(rule => rule.selector.target === 'node-member').at(-1));
    }
    for (const [location, rules] of this.overflowingFontSizes) {
      const participant = rules.some(rule => participantFontTarget(rule.selector.target));
      const graphSize = this.graphSizeErrors.has(location);
      const timingDefault = this.timingDefaultSizeErrors.has(location);
      if (participant && type === 'sequence') continue;
      if (rules.some(rule => selected.has(rule))) {
        this.error = this.syntax('FontSize digits exceed the native signed 32-bit integer range.', location,
          graphSize || timingDefault ? 'Use digits whose concatenated value is at most 2147483647; signs, decimal points and units are removed before this check.' :
            'Use digits whose concatenated value is at most 2147483647.');
        return;
      }
      const graphCaption = rules.some(({ selector }) => 'workflowScope' in selector && selector.workflowScope !== undefined ||
        'kind' in selector && (selector.kind === 'decision' || selector.kind === 'merge' || selector.kind === 'object'));
      const workflowDefault = rules.some(rule => rule.selector.target === 'node-header' &&
        (!('kind' in rule.selector) || rule.selector.kind === undefined)) && (this.options.workflowMargin || this.options.classicActivity);
      const sink = participant || graphCaption || workflowDefault || graphSize || timingDefault ? 'text surface' :
        rules.some(rule => rule.selector.target === 'divider' || rule.selector.target === 'delay') ? 'caption' : 'annotation';
      this.warning(`This overflowing FontSize is unused or replaced before a matching ${sink} consumes it.`, location);
    }
  }

  private selectTimingFontSizes(input: TimingCaptionSubjects, selected: Set<StyleRule | undefined>): void {
    const candidates = this.fontSizeRules('timing');
    // The legacy overflow check uses track mode and note shape. A tagged
    // signal can still draw the safe fallback when no ordinary size reads it.
    for (const track of input.tracks ?? []) {
      const match = matchingStyleRules(candidates, { id: track.id, kind: track.mode ?? 'robust' });
      if (track.style?.text?.size === undefined) selected.add(match.filter(rule => rule.selector.target === 'track').at(-1));
      if (track.signalStyle?.text?.size === undefined) selected.add(match.filter(rule => rule.selector.target === 'signal').at(-1));
    }
    const notes = candidates.filter(rule => rule.selector.target === 'note');
    for (const note of input.notes ?? []) {
      if (note.style?.text?.size === undefined)
        selected.add(matchingStyleRules(notes, { noteShape: note.shape === 'plain' ? 'rectangle' : 'folded' }).at(-1));
    }
  }

  private selectGraphFontSizeConsumers(type: DiagramType, selected: Set<StyleRule | undefined>): void {
    const candidates = this.fontSizeRules(type);
    const nodes = this.graphNodes ?? [];
    const rulesFor = (target: StyleSelector['target']) => candidates.filter(rule => rule.selector.target === target);
    const notes = rulesFor('note'), ports = rulesFor('port'), qualifiers = rulesFor('qualifier'), captions = rulesFor('edge');
    for (const node of nodes) {
      if (node.kind === 'note') {
        if (node.label && node.style?.text?.size === undefined)
          selected.add(matchingStyleRules(notes, { id: node.id, kind: node.kind, noteShape: node.noteShape ?? 'folded',
            stereotypes: nodeStereotypes(node), styleClasses: node.styleClasses }).at(-1));
        continue;
      }
      for (const port of node.ports ?? []) {
        if (port.style?.text?.size === undefined)
          selected.add(matchingStyleRules(ports, { id: port.id, kind: 'port', stereotypes: nodeStereotypes(port) }).at(-1));
      }
      if (node.style?.text?.size !== undefined) continue;
      const matching = matchingGraphTextRules(candidates, node, node);
      if (node.headerTextStyle?.size === undefined)
        selected.add(matching.filter(rule => rule.selector.target === 'node-header').at(-1));
      if (node.stereotypeTextStyle?.size === undefined && nodeStereotypes(node).some(Boolean))
        selected.add(matching.filter(rule => rule.selector.target === 'node-stereotype').at(-1));
      if (node.memberTextStyle?.size === undefined && (node.attributes.length || node.operations.length || node.body?.length || node.memberCompartments?.length))
        selected.add(matching.filter(rule => rule.selector.target === 'node-member').at(-1));
    }
    for (const edge of this.graphEdges) {
      for (const end of ['source', 'target'] as const) {
        if (edge[`${end}QualifierLabel`] === undefined && !edge[`${end}Qualifiers`]?.length) continue;
        const owner = nodes.find(node => node.id === edge[end === 'source' ? 'from' : 'to']);
        selected.add(matchingGraphTextRules(qualifiers, owner, owner).at(-1));
      }
      if (!(edge.label || edge.sourceRole || edge.targetRole || edge.sourceMultiplicity || edge.targetMultiplicity ||
        edge.sourceEndLabels || edge.targetEndLabels) || edge.style?.text?.size !== undefined || edge.style?.hidden) continue;
      selected.add(matchingStyleRules(captions, { id: edge.id, kind: edge.kind,
        labelPlacement: edge.labelPlacement, styleClasses: edge.styleClasses, stereotypes: edge.styleClasses }).at(-1));
    }
  }

  private assignMinimumWidth(raw: string, location: SourceLocation, stereotype?: string, nested = false): void {
    if (nested) {
      this.warning('Nested or prefixed classifier-width skin parameters have no native effect.',location,
        'Use global minClassWidth or sameClassWidth; CSS box roles use MinimumWidth.');
      return;
    }
    const { width,fallback,normalized } = readMinimumWidth(raw);
    if (fallback) this.warning('minClassWidth selects zero because this value has no finite numeric width.',location,
      'Use a finite nonnegative width; source values retain ASCII digits and decimal points.');
    else if (normalized) this.warning('minClassWidth normalizes signs, quotes and nonnumeric characters.',location,
      'Use the resulting nonnegative numeric width directly.');
    for (const selector of sourceMinimumWidthTargets(stereotype)) {
      const style = {minimumWidth:width};
      const rule: StyleRule = selector.target === 'node'
        ? {selector:{...selector,target:'node'},style}
        : {selector:{...selector,target:'participant'},style};
      const path = this.recordRule(rule,location);
      this.map[path+'.style.minimumWidth'] = location;
    }
  }

  private recordRule(rule: StyleRule, location: SourceLocation): string {
    const path = `styleRules.${this.rules.length}`;
    this.rules.push(rule);
    this.map[path] = location;
    return path;
  }

  /** PlantUML “Use styles with CSS” accepts Padding and Margin on
   * metadata. Apply the shared clockwise CSS 2.1 §8.3 side expansion
   * before constructing canonical annotation fields.
   * https://plantuml.com/style-evolution
   * https://www.w3.org/TR/CSS2/box.html#margin-properties */
  private assignAnnotationSpacing(role: AnnotationRole | 'root', property: 'padding' | 'margin', raw: string,
    location: SourceLocation, valueLocation: SourceLocation, family?: readonly DiagramType[]): void {
    const token = /^"[^"]*"$/.test(raw) ? raw.slice(1, -1).trim() : raw;
    const spacing = marginValue(token);
    if (spacing === undefined) this.warning(`This ${property} value selects the native zero fallback.`, location);
    else if (!BoxSpacingSchema.safeParse(spacing).success) {
      this.error = withSourceContext({ severity: 'error', code: 'text-unsupported', path: '$', location,
        message: 'This box-spacing value exceeds the supported numeric range.',
        hint: 'Use one to four integer distances no larger than 2147483647.' }, this.lines);
      return;
    }
    const distance = spacing ?? 0;
    for (const diagram of family ?? [undefined]) {
      for (const target of annotationsForRole(role, Boolean(family))) {
        const style = property === 'padding' ? { padding: distance } : { margin: distance };
        const path = this.recordRule({ selector: { target, cascade: 'source-order', ...(diagram && { diagram }) }, style }, location);
        this.map[`${path}.style.${property}`] = valueLocation;
      }
    }
    if (role === 'root' && property === 'margin' && !family) this.recordMargin(distance, location, valueLocation);
  }

  private assignBackground(value: string, literalHex: boolean, location: SourceLocation, valueLocation: SourceLocation,
    family?: readonly DiagramType[]): void {
    const parsed = this.parseBackground(value, literalHex, valueLocation);
    if (parsed) this.recordBackground(parsed.paint, parsed.stopOffsets, location, valueLocation, family);
  }

  private parseBackground(value: string, literalHex: boolean, valueLocation: SourceLocation) {
    const parsed = backgroundValue(value, literalHex);
    if ('message' in parsed) {
      this.error = this.syntax(parsed.message, { ...valueLocation, column: valueLocation.column + parsed.offset });
      return;
    }
    return parsed;
  }

  private recordBackground(background: BackgroundPaint, stopOffsets: [number, number] | undefined, location: SourceLocation,
    valueLocation: SourceLocation, family?: readonly (DiagramType | undefined)[]): void {
    for (const path of this.append({ background }, 'background', location, valueLocation, family)) {
      stopOffsets?.forEach((offset, index) => {
        this.map[`${path}.${index ? 'to' : 'from'}`] = { ...valueLocation, column: valueLocation.column + offset };
      });
    }
  }

  private assignMargin(value: string, location: SourceLocation, valueLocation: SourceLocation): void {
    const margin = marginValue(value);
    if (margin === undefined) {
      this.warning('This Margin value selects the native zero fallback.', location);
    } else if (!BoxSpacingSchema.safeParse(margin).success) {
      this.error = withSourceContext({
        severity: 'error', code: 'text-unsupported', path: '$', location,
        message: 'This box-spacing value exceeds the supported numeric range.',
        hint: 'Use one to four integer distances no larger than 2147483647.',
      }, this.lines);
      return;
    }
    this.recordMargin(margin ?? 0, location, valueLocation);
  }

  private recordMargin(spacing: BoxSpacing, location: SourceLocation, valueLocation: SourceLocation): void {
    // The compact Activity/Flowchart dialect uses half the authored
    // document distances. Canonical input remains in logical pixels.
    if (this.options.workflowMargin) {
      const { top, right, bottom, left } = typeof spacing === 'number'
        ? { top: spacing, right: spacing, bottom: spacing, left: spacing } : spacing;
      spacing = { top: top / 2, right: right / 2, bottom: bottom / 2, left: left / 2 };
    }
    this.append({ margin: spacing }, 'margin', location, valueLocation);
  }

  private append(style: Pick<PageStyle, 'background' | 'margin'>, field: 'background' | 'margin', location: SourceLocation,
    valueLocation: SourceLocation, family: readonly (DiagramType | undefined)[] = [undefined]): string[] {
    const paths = [];
    for (const diagram of family) {
      const path = `styleRules.${this.rules.length}`;
      // The Object family scope retains its kind qualifier for canonical
      // validation. A page rule cannot select an individual kind.
      this.rules.push({ selector: { target: 'page', ...(diagram && { diagram }), cascade: 'source-order',
        ...(diagram === 'object' && { kind: 'object' }) }, style });
      this.map[path] = location;
      const valuePath = `${path}.style.${field}`;
      this.map[valuePath] = valueLocation;
      paths.push(valuePath);
    }
    return paths;
  }
}
