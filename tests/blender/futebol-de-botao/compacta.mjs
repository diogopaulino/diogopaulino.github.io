// Comprime o sala.glb em Draco. Dependências só desta ferramenta: @gltf-transform/{core,extensions,functions} e draco3dgltf.
// GT=<pasta com node_modules> node compacta.mjs <pasta assets>
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { stat } from 'node:fs/promises';
const req = createRequire(join(process.env.GT, 'x.js'));
const { NodeIO } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { weld, dedup, prune, draco } = req('@gltf-transform/functions');
const d3 = req('draco3dgltf');
const file = join(process.argv[2], 'sala.glb');
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'draco3d.encoder': await d3.createEncoderModule(), 'draco3d.decoder': await d3.createDecoderModule() });
const doc = await io.read(file);
await doc.transform(weld(), dedup({ keepUniqueNames: true }), prune({ keepAttributes: true, keepLeaves: true }), draco({ method: 'edgebreaker', encodeSpeed: 3, decodeSpeed: 5, quantizePosition: 14, quantizeNormal: 9, quantizeTexcoord: 13, quantizeColor: 10, quantizationVolume: 'scene' }));
await io.write(file, doc);
console.log((await stat(file)).size, doc.getRoot().listMeshes().map(m => m.getName() + ':' + m.listPrimitives().map(p => p.getAttribute('POSITION').getCount()).reduce((a, b) => a + b)));
