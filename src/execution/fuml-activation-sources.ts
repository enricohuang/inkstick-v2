// Source identities/hashes only;independently authored runtime.
import { immutableData } from '../semantic/immutable.js';
export const fumlActivationSources = immutableData({
  profile: 'fuml-1.4',
  sourceUrl: 'https://www.omg.org/spec/FUML/20180501/fUML_Semantics.xmi',
  originalSourceSha256: '08e911dcc687fb236718a8909c6281cc6869320b085aad595a3e3b4c95a4fb18',
  transportSha256: 'a340f0ee989406429152f36404f07dcc9d54b1443e13b786efb0307f8f8d855d',
  methods: {
    'Token.transfer': {
      sourceId: 'fUML_Semantics-Semantics-Activities-Token-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[1]/ownedBehavior[1]',
      bodySha256: ['3508b7d0bdfe10305ffd438f81c73bf300f492b041210970d9397483f039355c'],
    },
    'Token.withdraw': {
      sourceId: 'fUML_Semantics-Semantics-Activities-Token-ownedBehavior-2',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[1]/ownedBehavior[2]',
      bodySha256: ['a72ad7b8e0610cf516d780e8c1a1ead7fa3ef045d191313bfb6c02712aa19e11'],
    },
    'Token.isWithdrawn': {
      sourceId: 'fUML_Semantics-Semantics-Activities-Token-ownedBehavior-3',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[1]/ownedBehavior[3]',
      bodySha256: ['4858729000ce539bbc9b6c16c9661a69105623bc8cf6d7b6a99aaee9ca2d85f2'],
    },
    'Offer.getOfferedTokens': {
      sourceId: 'fUML_Semantics-Semantics-Activities-Offer-ownedBehavior-2',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[2]/ownedBehavior[2]',
      bodySha256: ['c3d14f345b799e0e0b23f88251700213e6c5e5919f3615c7022541a254149211'],
    },
    'Offer.removeWithdrawnTokens': {
      sourceId: 'fUML_Semantics-Semantics-Activities-Offer-ownedBehavior-4',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[2]/ownedBehavior[4]',
      bodySha256: ['cc6ee950f3a0e0a2ac0a4c8294123d08806a3ab1eae0ac7beca1512f03580270'],
    },
    'ObjectToken.copy': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectToken-ownedBehavior-2',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[3]/ownedBehavior[2]',
      bodySha256: ['90597c19305f351d284326f85a6e2b064d9a1d389ee2cae855bc7e70693e1eec'],
    },
    'ObjectToken.getValue': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectToken-ownedBehavior-4',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[3]/ownedBehavior[4]',
      bodySha256: ['956796b8afeb6769b3fa20841b8dbe430b68a4fd65558b3f304e3981124f344b'],
    },
    'ObjectNodeActivation.run': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectNodeActivation-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[4]/ownedBehavior[1]',
      bodySha256: ['9df9e6a8f65006b9cf8b181af6055a2cf71bb8a04ab4f882e712d59d0dc919dd'],
    },
    'ObjectNodeActivation.sendOffers': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectNodeActivation-ownedBehavior-2',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[4]/ownedBehavior[2]',
      bodySha256: ['d5d8364df98dd55edbee5f45df1a5e9463d521211f17dd9e170f59628c4ea6b6'],
    },
    'ObjectNodeActivation.addToken': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectNodeActivation-ownedBehavior-4',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[4]/ownedBehavior[4]',
      bodySha256: ['ee658a776d41aac876940a1dfd83721872ca6407931b9d42480c5cba184c0e9f'],
    },
    'ObjectNodeActivation.removeToken': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectNodeActivation-ownedBehavior-5',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[4]/ownedBehavior[5]',
      bodySha256: ['e92f5d387fc15692fe7b0664d83a0943a1094714e8cf9373bc4aec03deb585a9'],
    },
    'ObjectNodeActivation.sendUnofferedTokens': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectNodeActivation-ownedBehavior-8',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[4]/ownedBehavior[8]',
      bodySha256: ['caa88a9885ff9ee2e813549d584a16377b0dd8a7a4162a5b3cb0925cd52ddddb'],
    },
    'ObjectNodeActivation.countUnofferedTokens': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectNodeActivation-ownedBehavior-9',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[4]/ownedBehavior[9]',
      bodySha256: ['a5378c3dcc1a79c95516e524738fcb460248f72cef4557128d0352107cbf2df8'],
    },
    'ObjectNodeActivation.getUnofferedTokens': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ObjectNodeActivation-ownedBehavior-10',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[4]/ownedBehavior[10]',
      bodySha256: ['f317b66e355eaada63ecf667cf0604b17428c3529e7713f49421dfd8b2bfbedf'],
    },
    'ActivityEdgeInstance.sendOffer': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityEdgeInstance-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[13]/ownedBehavior[1]',
      bodySha256: ['34f4b78419ab5d3fcd172fdabcfb5a71a6a4d11d50648944c4f89c9e1202c734'],
    },
    'ActivityExecution.execute': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityExecution-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[14]/ownedBehavior[1]',
      bodySha256: ['d9923494f5a2711a6a2def226e93d46ffec6d9c0ee571df9a1ed00560dc38586'],
    },
    'ActivityNodeActivation.initialize': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[1]',
      bodySha256: ['f974cedf7b801c34811aad621b0963d67f0552da5351387eec533b808b1b93bc'],
    },
    'ActivityNodeActivation.run': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-2',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[2]',
      bodySha256: ['00bec4c8a64f381201d125639330cce611a55291b5993b6896a6e1ecbad502b7'],
    },
    'ActivityNodeActivation.receiveOffer': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-3',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[3]',
      bodySha256: ['de324373449ebfe806b7b3e608cd8e654f1b97ff08f0db27b1d2c11165324276'],
    },
    'ActivityNodeActivation.takeOfferedTokens': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-4',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[4]',
      bodySha256: ['89aacb13869613d31a2dc9e4dc2cd307015daaeb0b536cde5c9c677df0c60235'],
    },
    'ActivityNodeActivation.sendOffers': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-5',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[5]',
      bodySha256: ['b843279c99710f88063e620fb075155b8a7df1880e2e9632515dbbe62668760b'],
    },
    'ActivityNodeActivation.isReady': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-7',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[7]',
      bodySha256: ['aab74690e85cc746705988ddf3f6ad62eead1f99f690159f9ae0021d5f21fc4b'],
    },
    'ActivityNodeActivation.isRunning': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-8',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[8]',
      bodySha256: ['bc4dd223c0a6c134e937cfc434102178d5cd14e4bb11efe36810c8b72683abb8'],
    },
    'ActivityNodeActivation.addOutgoingEdge': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-9',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[9]',
      bodySha256: ['75ada4a6634b89e1249ae17e1e13b49bb3b723154cc03538f2631a8929d117ac'],
    },
    'ActivityNodeActivation.addIncomingEdge': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-10',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[10]',
      bodySha256: ['c2dc395d1a38c7248b307fe3b64d3dcd1a744dd8a574ae19493c3b4419b7f468'],
    },
    'ActivityNodeActivation.createNodeActivations': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-11',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[11]',
      bodySha256: ['0f347b0f59515df30db0939184ea9a085b4e56b261d438dca4fa7cfaf7f54ada'],
    },
    'ActivityNodeActivation.createEdgeInstances': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-12',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[12]',
      bodySha256: ['c18a3e3233ce034fc2533492f5938a16cc48e2ef9c8ebb56e28c78557c2027f9'],
    },
    'ActivityNodeActivation.isSourceFor': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-13',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[13]',
      bodySha256: ['c05c9a2c13b3bc9409e958274fe03c8406700f1c025144201fd1d34cad0cf1ea'],
    },
    'ActivityNodeActivation.getActivityExecution': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-14',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[14]',
      bodySha256: ['06580b445549e380703fbeca23beb65cc68233323dd99e393320a1fb8ff709e2'],
    },
    'ActivityNodeActivation.getNodeActivation': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-17',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[17]',
      bodySha256: ['b76f4b15c94bbfd4d2e03e94399921eeb188a33a803fef4973f6699b4213228c'],
    },
    'ActivityNodeActivation.addToken': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-18',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[18]',
      bodySha256: ['d0eaf2310f5f53cda2131539026a6f7e89bb92f9bf129bce3c264110c5ac52f4'],
    },
    'ActivityNodeActivation.removeToken': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-19',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[19]',
      bodySha256: ['61acf1e259cbc25b1ac0ec7bf80ddcf426db88f386e2ae197756a82c496cdb9b'],
    },
    'ActivityNodeActivation.addTokens': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-20',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[20]',
      bodySha256: ['0626ba5b6343d6f7cd64eaf7802b2108cd472d295c0636ff820b36a299c2b7b2'],
    },
    'ActivityNodeActivation.getTokens': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivation-ownedBehavior-23',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[16]/ownedBehavior[23]',
      bodySha256: ['0eaf7fba626baa1bd2d64b194d0394c4430852793fd2775fd0a389ba6a5b22e7'],
    },
    'ActivityNodeActivationGroup.run': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[1]',
      bodySha256: ['7b0eca19b216aad71c5abfdd7293028139e1724867488e04bb47a0afd6d5594d'],
    },
    'ActivityNodeActivationGroup.checkIncomingEdges': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-2',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[2]',
      bodySha256: ['871328a5326fbaf4a9f095bb6a351cb6ac4749a02881d3021e86f7bde58800ea'],
    },
    'ActivityNodeActivationGroup.activate': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-4',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[4]',
      bodySha256: ['207659c4d6f8b3f745c4a861886bb23216ae555779a3007d7db9129311a6b581'],
    },
    'ActivityNodeActivationGroup.createNodeActivations': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-6',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[6]',
      bodySha256: ['a2201edb842c5a95504535d1d7009756b703bfac466a2c2dfbe83fd314b29933'],
    },
    'ActivityNodeActivationGroup.createNodeActivation': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-7',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[7]',
      bodySha256: ['7e4576e9326115e9273b584787b04150c7a0f38663d9e3b17faedfea56b703e7'],
    },
    'ActivityNodeActivationGroup.getNodeActivation': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-9',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[9]',
      bodySha256: ['f562a68bc760c7a1a96c3da94ebf8f0b65d853d5d50e19f26c4b489477630b0d'],
    },
    'ActivityNodeActivationGroup.createEdgeInstances': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-10',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[10]',
      bodySha256: ['cd8a87a2c8f4a4c0b61c9da868d5405a3abd9b6626425b5b9f3c2c7585bb1501'],
    },
    'ActivityNodeActivationGroup.getActivityExecution': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-12',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[12]',
      bodySha256: ['03dbfbe85fd76381cccb40d2cdf583770e97c0152b9254c544a6f2475f3f2725'],
    },
    'ActivityNodeActivationGroup.getOutputParameterNodeActivations': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityNodeActivationGroup-ownedBehavior-13',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[17]/ownedBehavior[13]',
      bodySha256: ['1da318f20a96137ecb0c945ead7a4298f645e73b4f8c0005f0e6083582cd3eba'],
    },
    'ActivityParameterNodeActivation.fire': {
      sourceId: 'fUML_Semantics-Semantics-Activities-ActivityParameterNodeActivation-ownedBehavior-1',
      sourcePath:
        '/XMI[1]/Package[1]/packagedElement[1]/packagedElement[7]/packagedElement[18]/ownedBehavior[1]',
      bodySha256: ['7bf20dd6b30e700d1fcc528fcb0d30868f9fc25322e0b67ec92c922038ce3add'],
    },
    'ActivityEdgeInstance.takeOfferedTokens': {
      sourceId: 'FUML-1.4-PDF-8.9.2.1-operation-5',
      sourcePath: '/PDF/8.9.2.1/operations/5',
      bodySha256: ['8448459f56825d2a4ba24d42f2101dbc7b313611412c5c0fadfdec1c70e0fdbc'],
    },
  },
} as const);
