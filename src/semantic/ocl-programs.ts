import { immutableData } from './immutable.js';
import type { NativeOclExpressionDocument, NativeOclExpressionNode as Expr } from './ocl-expression.js';
const self: Expr = { kind: 'self' },
  variable = (name: string): Expr => ({ kind: 'variable', name }),
  prop = (source: Expr, property: string): Expr => ({ kind: 'property', source, property }),
  field = (name: string) => prop(self, name),
  call = (source: Expr, operation: string, args: Expr[] = [], navigation: 'dot' | 'arrow' = 'dot'): Expr => ({
    kind: 'call',
    source,
    operation,
    arguments: args,
    navigation,
  }),
  integer = (value: string): Expr => ({ kind: 'literal', value: { kind: 'integer', value } }),
  iterator = (source: Expr, operation: string, name: string, body: Expr): Expr => ({
    kind: 'iterator',
    operation,
    source,
    variable: name,
    body,
  });
const program = (id: string, context: string, expression: Expr) => ({
  id,
  context,
  document: {
    format: 'inkstick.ocl-expression',
    version: 1,
    oclVersion: '2.3.1',
    expression,
  } as NativeOclExpressionDocument,
});
const associations: Expr = call(
    { kind: 'literal', value: { kind: 'type', domain: 'metamodel', name: 'Association' } },
    'allInstances',
  ),
  association = variable('association'),
  ends = prop(association, 'memberEnd');
const useCaseType: Expr = { kind: 'literal', value: { kind: 'type', domain: 'metamodel', name: 'UseCase' } },
  candidate = variable('candidate'),
  useCases = variable('usecases'),
  gen = variable('gen'),
  general = prop(gen, 'general'),
  specific = prop(gen, 'specific'),
  powertype = field('powertype'),
  not = (expression: Expr) => call(expression, 'not'),
  and = (left: Expr, right: Expr) => call(left, 'and', [right]);
const associationUseCases = call(
  iterator(
    iterator(prop(ends, 'type'), 'select', 'candidate', call(candidate, 'oclIsKindOf', [useCaseType])),
    'collect',
    'candidate',
    call(candidate, 'oclAsType', [useCaseType]),
  ),
  'asSet',
  [],
  'arrow',
);
const subjectCount = call(
  iterator(useCases, 'collect', 'usecase', prop(variable('usecase'), 'subject')),
  'size',
  [],
  'arrow',
);
const noAssociationToUseCase = iterator(
  associations,
  'forAll',
  'association',
  call(call(prop(ends, 'type'), 'includes', [self], 'arrow'), 'implies', [
    {
      kind: 'let',
      name: 'usecases',
      value: associationUseCases,
      in: call(call(call(useCases, 'size', [], 'arrow'), '>', [integer('1')]), 'implies', [
        call(subjectCount, '>', [integer('1')]),
      ]),
    },
  ]),
);
// Bind the selected constraint programs to their native metaclass receivers.
export const nativeOclPrograms = immutableData([
  // UML 2.5.1 §§11.8.3.8 and 10.5.1.6 constrain two distinct Behavior roles.
  program(
    'Class-passive_class',
    'Class',
    call(call(field('isActive'), 'not'), 'implies', [
      call(call(field('ownedReception'), 'isEmpty', [], 'arrow'), 'and', [
        call(field('classifierBehavior'), '=', [{ kind: 'literal', value: { kind: 'null' } }]),
      ]),
    ]),
  ),
  program(
    'BehavioredClassifier-class_behavior',
    'BehavioredClassifier',
    call(call(field('classifierBehavior'), 'notEmpty', [], 'arrow'), 'implies', [
      call(prop(field('classifierBehavior'), 'specification'), 'isEmpty', [], 'arrow'),
    ]),
  ),
  // UML 2.5.1 §§18.2.1.4 and 18.2.5.6 test name presence.
  program('Actor-must_have_name', 'Actor', call(field('name'), 'notEmpty', [], 'arrow')),
  program('UseCase-must_have_name', 'UseCase', call(field('name'), 'notEmpty', [], 'arrow')),
  program(
    'UseCase-binary_associations',
    'UseCase',
    iterator(
      associations,
      'forAll',
      'association',
      call(call(prop(ends, 'type'), 'includes', [self], 'arrow'), 'implies', [
        call(call(ends, 'size', [], 'arrow'), '=', [integer('2')]),
      ]),
    ),
  ),
  // UML 2.5.1 §9.9.8.6 evaluates membership in the modeled generalization set.
  program(
    'GeneralizationSet-generalization_same_classifier',
    'GeneralizationSet',
    call(
      call(
        call(
          iterator(
            field('generalization'),
            'collect',
            'generalization',
            prop(variable('generalization'), 'general'),
          ),
          'asSet',
          [],
          'arrow',
        ),
        'size',
        [],
        'arrow',
      ),
      '<=',
      [integer('1')],
    ),
  ),
  // UML 2.5.1 §§18.2.5.6 and 18.2.2.5 use the actual Include and Extend ends.
  program(
    'UseCase-cannot_include_self',
    'UseCase',
    not(call(call(self, 'allIncludedUseCases'), 'includes', [self], 'arrow')),
  ),
  program(
    'Extend-extension_points',
    'Extend',
    iterator(
      field('extensionLocation'),
      'forAll',
      'xp',
      call(prop(field('extendedCase'), 'extensionPoint'), 'includes', [variable('xp')], 'arrow'),
    ),
  ),
  program('ExtensionPoint-must_have_name', 'ExtensionPoint', call(field('name'), 'notEmpty', [], 'arrow')),
  program(
    'GeneralizationSet-maps_to_generalization_set',
    'GeneralizationSet',
    call(call(powertype, '<>', [{ kind: 'literal', value: { kind: 'null' } }]), 'implies', [
      iterator(
        field('generalization'),
        'forAll',
        'gen',
        and(
          and(
            and(
              not(call(general, '=', [powertype])),
              not(call(call(general, 'allParents'), 'includes', [powertype], 'arrow')),
            ),
            not(call(specific, '=', [powertype])),
          ),
          not(call(call(powertype, 'allParents'), 'includes', [specific], 'arrow')),
        ),
      ),
    ]),
  ),
  program('UseCase-no_association_to_use_case', 'UseCase', noAssociationToUseCase),
]);
// The first two rules also form the standalone Class and Behavior report.
export const nativeClassBehaviorPrograms = nativeOclPrograms.slice(0, 2);
