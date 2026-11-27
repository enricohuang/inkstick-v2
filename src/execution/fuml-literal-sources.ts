// Method identities and body digests from OMG fUML 1.4, ptc/18-05-04.
// The transport digest covers one escaped XML ampersand. Its decoded
// method text and all other document bytes are preserved.
import { immutableData } from '../semantic/immutable.js';
export const fumlLiteralSources = immutableData({
  profile: 'fuml-1.4',
  sourceUrl: 'https://www.omg.org/spec/FUML/20180501/fUML_Semantics.xmi',
  originalSourceSha256: '08e911dcc687fb236718a8909c6281cc6869320b085aad595a3e3b4c95a4fb18',
  transportSha256: 'a340f0ee989406429152f36404f07dcc9d54b1443e13b786efb0307f8f8d855d',
  methods: {
    'LiteralBooleanEvaluation.evaluate': {
      sourceId: 'fUML_Semantics-Semantics-Values-LiteralBooleanEvaluation-ownedBehavior',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[2]/packagedElement[1]/ownedBehavior[1]',
      bodySha256: ['e4e04a1f2bdd82d5a18f9db67b2b87209f828e63ee9efd6dfd25b3d0205b4485'],
    },
    'LiteralEvaluation.getType': {
      sourceId: 'fUML_Semantics-Semantics-Values-LiteralEvaluation-ownedBehavior',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[2]/packagedElement[2]/ownedBehavior[1]',
      bodySha256: ['04873d77592e8822c7584308c931a2c16c8d0be15139810239ef8ddca6e105a7'],
    },
    'LiteralIntegerEvaluation.evaluate': {
      sourceId: 'fUML_Semantics-Semantics-Values-LiteralIntegerEvaluation-ownedBehavior',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[2]/packagedElement[3]/ownedBehavior[1]',
      bodySha256: ['ac8ee1bd3999ea2e44de3afe3a51f7357944997aab74e330d84534a81bac50b4'],
    },
    'LiteralNullEvaluation.evaluate': {
      sourceId: 'fUML_Semantics-Semantics-Values-LiteralNullEvaluation-ownedBehavior',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[2]/packagedElement[4]/ownedBehavior[1]',
      bodySha256: ['1dc3d650d845c725b9c79aba2762a319183a105156b53572bdd0cc72c931e4b8'],
    },
    'LiteralStringEvaluation.evaluate': {
      sourceId: 'fUML_Semantics-Semantics-Values-LiteralStringEvaluation-ownedBehavior',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[2]/packagedElement[5]/ownedBehavior[1]',
      bodySha256: ['4c29e3b70253b7c0e28087f68323132fb4d352f4c38735f4104e79c85ee03976'],
    },
    'LiteralUnlimitedNaturalEvaluation.evaluate': {
      sourceId: 'fUML_Semantics-Semantics-Values-LiteralUnlimitedNaturalEvaluation-ownedBehavior',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[2]/packagedElement[6]/ownedBehavior[1]',
      bodySha256: ['4934b15c4b7ac1d327bd213de696d528518a9fb8fa25116cb0e92ecb74f62a73'],
    },
    'LiteralRealEvaluation.evaluate': {
      sourceId: 'fUML_Semantics-Semantics-Values-LiteralRealEvaluation-ownedBehavior',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[2]/packagedElement[10]/ownedBehavior[1]',
      bodySha256: ['c8c96c5fc81bcb875e0ea839be95183879d68b9c778641c9b2e913e85b686a0a'],
    },
    'ExecutionFactory.createEvaluation': {
      sourceId: 'fUML_Semantics-Semantics-Loci-ExecutionFactory-ownedBehavior-2',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[8]/packagedElement[2]/ownedBehavior[2]',
      bodySha256: ['46bda94669bb8a59d5dbefd4cf36486ed83905c8e787229269465aa56b03377e'],
    },
    'ExecutionFactory.getBuiltInType': {
      sourceId: 'fUML_Semantics-Semantics-Loci-ExecutionFactory-ownedBehavior-6',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[8]/packagedElement[2]/ownedBehavior[6]',
      bodySha256: ['cb37b16b5f67e4fc0d55e33a84d4804a51e3666a1b83e3d35598c0cbd753fc90'],
    },
    'ExecutionFactory.instantiateVisitor': {
      sourceId: 'fUML_Semantics-Semantics-Loci-ExecutionFactory-ownedBehavior-10',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[8]/packagedElement[2]/ownedBehavior[10]',
      bodySha256: ['34325a4867336f76d404c6c05b5a9fee4f4a99a5900b5ab5db9da83133e4dc1e'],
    },
    'Executor.evaluate': {
      sourceId: 'fUML_Semantics-Semantics-Loci-Executor-ownedBehavior-2',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[8]/packagedElement[3]/ownedBehavior[2]',
      bodySha256: ['f49d1406bdec9e1d03c9cd90ee82901e8e3f759e1a566dac5a4ff71b9718cbe1'],
    },
  },
} as const);
