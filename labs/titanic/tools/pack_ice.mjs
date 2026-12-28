// Junta os pedaços de ice.py em um GLB com meshopt. Precisa de @gltf-transform/core, extensions, functions e meshoptimizer fora do repositório.
// uso: node pack_ice.mjs <pasta_dos_json> <saida.glb>   (NODE_PATH ou pasta com node_modules em $NPM)
import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
const req = createRequire((process.env.NPM ?? process.cwd()) + '/x.js');
const get = async (n) => import(pathToFileURL(req.resolve(n)));
const { Document, NodeIO } = await get('@gltf-transform/core');
const { EXTMeshoptCompression, KHRMeshQuantization } = await get('@gltf-transform/extensions');
const { quantize } = await get('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await get('meshoptimizer');
await MeshoptEncoder.ready;
const [,, dir, out] = process.argv;
const doc = new Document();
const buf = doc.createBuffer();
const scene = doc.createScene();
const mat = doc.createMaterial('ice');
for (const f of readdirSync(dir).filter((n) => n.endsWith('.json')).sort()) {
    const d = JSON.parse(readFileSync(`${dir}/${f}`));
    const name = f.slice(0, -5);
    let idx = new Uint32Array(d.i);
    const n = d.p.length / 3;
    const cols = { POSITION: [new Float32Array(d.p), 3] };
    // com mapa de normais no espaço do objeto a normal do vértice sobra
    if (d.t) cols.TEXCOORD_0 = [new Float32Array(d.t), 2]; else cols.NORMAL = [new Float32Array(d.n), 3];
    // a ordem dos triângulos do pé é proposital (rasos primeiro): ali só os vértices são reordenados
    let map = new Int32Array(n).fill(-1);
    let k = 0;
    if (name.startsWith('foot')) idx = idx.map((v) => (map[v] < 0 ? (map[v] = k++) : map[v]));
    else { [map, k] = MeshoptEncoder.reorderMesh(idx, true, true); map = map.map((v) => (v === 0xffffffff ? -1 : v)); map = Int32Array.from(map); }
    const p = doc.createPrimitive().setMaterial(mat).setIndices(doc.createAccessor().setArray(k < 65535 ? new Uint16Array(idx) : idx).setType('SCALAR').setBuffer(buf));
    for (const [key, [src, c]] of Object.entries(cols)) {
        const o = new Float32Array(k * c);
        for (let v = 0; v < n; v++) if (map[v] >= 0) for (let j = 0; j < c; j++) o[map[v] * c + j] = src[v * c + j];
        p.setAttribute(key, doc.createAccessor().setArray(o).setType('VEC' + c).setBuffer(buf));
    }
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(p)));
}
await doc.transform(quantize({ quantizePosition: 13, quantizeNormal: 8, quantizeTexcoord: 12 }));
doc.createExtension(KHRMeshQuantization).setRequired(true);
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
await io.write(out, doc);
