// Source method IDs and hashes from OMG fUML 1.4, ptc/18-05-04.
import { immutableData } from '../semantic/immutable.js';
export const fumlInvocationSources = immutableData({
  profile: 'fuml-1.4',
  sourceUrl: 'https://www.omg.org/spec/FUML/20180501/fUML_Semantics.xmi',
  originalSourceSha256: '08e911dcc687fb236718a8909c6281cc6869320b085aad595a3e3b4c95a4fb18',
  transportSha256: 'a340f0ee989406429152f36404f07dcc9d54b1443e13b786efb0307f8f8d855d',
  methods: {
    'Object.destroy': {
      sourceId: 'fUML_Semantics-Semantics-StructuredClassifiers-Object-ownedBehavior-4',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[4]/packagedElement[2]/ownedBehavior[4]',
      bodySha256: ['07f354feedd9c4415f2743f588fdbeceebc49c3f1863f623e52329d71b697186'],
    },
    'ExtensionalValue.destroy': {
      sourceId: 'fUML_Semantics-Semantics-StructuredClassifiers-ExtensionalValue-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[4]/packagedElement[4]/ownedBehavior[1]',
      bodySha256: ['0c128e0117c9376b4485d38a9e3f2cf46df828e8b0de7ceb56e33df70e7e6db4'],
    },
    'ExecutionFactory.createExecution': {
      sourceId: 'fUML_Semantics-Semantics-Loci-ExecutionFactory-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[8]/packagedElement[2]/ownedBehavior[1]',
      bodySha256: ['8564d01d3b038afecee0e0eada2c260999377d25862dbdec35ef0387817d7b11'],
    },
    'Executor.execute': {
      sourceId: 'fUML_Semantics-Semantics-Loci-Executor-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[8]/packagedElement[3]/ownedBehavior[1]',
      bodySha256: ['0017b7690eadea0cd61eab59d87bb5f85d243b079159afadd84351503895fe14'],
    },
    'Locus.remove': {
      sourceId: 'fUML_Semantics-Semantics-Loci-Locus-ownedBehavior-5',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[8]/packagedElement[5]/ownedBehavior[5]',
      bodySha256: ['86aca21beb1de7dfdf7d969092aebbf39db3eee0189d0872613b6d16909b13f2'],
    },
  },
} as const);
