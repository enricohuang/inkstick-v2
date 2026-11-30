import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { Style } from './model.js';

export type ConditionViewParameter = 'conditionstyle' | 'conditionendstyle';
export const conditionViewSkin = /^skinparam\s+(conditionstyle|conditionendstyle)(?:<<([^<>]+)>>)?(?:\s+(.*))?$/id;

export function isConditionViewParameter(value: string): value is ConditionViewParameter {
  return value === 'conditionstyle' || value === 'conditionendstyle';
}

export interface ConditionViewSetting {
  key: ConditionViewParameter;
  value: string;
  location: SourceLocation;
  qualified: boolean;
}

export interface WorkflowConditionViews {
  predicate?: { value: NonNullable<Style['conditionStyle']>; location: SourceLocation };
  merge?: { value: 'diamond' | 'hline'; location: SourceLocation };
}

/** PlantUML Activity “Condition Style” and “Condition End Style” use
 * the final global setting. Resolve it after the source has been read
 * so a declaration after the diagram affects the same factories.
 * https://plantuml.com/activity-diagram-beta#d6bf58f32e2a3e02
 * https://plantuml.com/activity-diagram-beta#27fee13230d4c6de */
export function resolveWorkflowConditionViews(
  settings: readonly ConditionViewSetting[], modern: boolean, lines: readonly string[], diagnostics: Diagnostic[],
): WorkflowConditionViews {
  const warn = (setting: ConditionViewSetting, code: string, message: string, hint: string) => {
    diagnostics.push(withSourceContext({ code, message, severity: 'warning', path: '$', location: setting.location, hint }, lines));
  };
  for (const setting of settings) if (setting.qualified || !modern) warn(setting, 'text-condition-noop',
    setting.qualified ? 'Qualified condition styles have no native effect.' : 'This diagram does not consume Activity condition styles.',
    'Use a global conditionStyle or ConditionEndStyle in modern Activity text.');
  if (!modern) return {};
  const latest = (key: ConditionViewParameter) => settings.filter(setting => setting.key === key && !setting.qualified).at(-1);
  const result: WorkflowConditionViews = {};
  const predicate = latest('conditionstyle');
  if (predicate) {
    const spelling = predicate.value.toLowerCase();
    const value = spelling === 'diamond' ? 'diamond' : spelling === 'insidediamond' || spelling === 'foo1' ? 'inside-diamond' : 'inside';
    if (!['inside', 'diamond', 'insidediamond', 'foo1'].includes(spelling))
      warn(predicate, 'text-condition-fallback', 'This condition style selects the native inside fallback.',
        'Use inside, diamond or InsideDiamond without quotes.');
    result.predicate = { value, location: predicate.location };
  }
  const merge = latest('conditionendstyle');
  if (merge) {
    const spelling = merge.value.toLowerCase();
    if (!['diamond', 'hline'].includes(spelling))
      warn(merge, 'text-condition-fallback', 'This condition end style selects the native diamond fallback.',
        'Use diamond or hline without quotes.');
    result.merge = { value: spelling === 'hline' ? 'hline' : 'diamond', location: merge.location };
  }
  return result;
}
