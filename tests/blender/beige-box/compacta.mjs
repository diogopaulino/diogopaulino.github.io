// Comprime o glTF exportado: WebP por importância, malha quantizada e meshopt.
// Dependências só desta ferramenta: @gltf-transform/{core,extensions,functions}, meshoptimizer e sharp.
// GT=<pasta com node_modules> BEIGE_WORK=... node compacta.mjs <pasta de saída>
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { stat } from 'node:fs/promises';
const req = createRequire(join(process.env.GT, 'x.js'));
const { NodeIO, Logger } = req('@gltf-transform/core');
const { ALL_EXTENSIONS } = req('@gltf-transform/extensions');
const { dedup, prune, reorder, quantize, resample, simplify } = req('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptSimplifier } = req('meshoptimizer');
const sharp = req('sharp');
const out = process.argv[2], work = process.env.BEIGE_WORK;
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const BIG = /^(diff|nor|atlas_p|diff-1|keys)$/;
const SMALL = /duck|football|stationery|postcard.*(nor|rough)|Ukulele|alarm_clock.*nor|cardboard|side_table|small_wooden|spec|smudge|roller|disc_|fonekeys|grille/;
for (const [name, k, q] of [['quarto', 1, 82], ['quarto-leve', .5, 76]]) {
    const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
    io.setLogger(new Logger(Logger.Verbosity.ERROR));
    const doc = await io.read(join(work, 'glb/quarto.gltf'));
    await doc.transform(dedup(), prune({ keepExtras: true, keepLeaves: true, keepAttributes: true }));
    // a quantização muda a origem do nó da malha: quem gira ou desliza ganha um nó próprio, com o pivô original
    for (const n of doc.getRoot().listNodes()) {
        const e = n.getExtras();
        if (!n.getMesh() || !(e.dyn || e.id || e.slat !== undefined || /_hand$|_blades$/.test(n.getName()))) continue;
        n.addChild(doc.createNode(n.getName() + '_malha').setMesh(n.getMesh()));
        n.setMesh(null);
    }
    let bytes = 0;
    const px = new Set(doc.getRoot().listMaterials().flatMap(m => [m.getBaseColorTexture(), m.getEmissiveTexture()]).filter(Boolean));
    await Promise.all(doc.getRoot().listTextures().map(async t => {
        const n = t.getName() || t.getURI();
        const src = sharp(t.getImage());
        const { width, hasAlpha } = await src.metadata();
        const max = (BIG.test(n) ? 2048 : SMALL.test(n) ? 512 : 1024) * (/keys/.test(n) ? 1 : k);
        const w = Math.min(width, max);
        const data = await src.resize({ width: w, kernel: 'lanczos3' }).webp(px.has(t) ? { quality: q, effort: 6 } : { quality: q + 4, effort: 6, smartSubsample: true }).toBuffer();
        t.setImage(new Uint8Array(data)).setMimeType('image/webp').setURI('');
        bytes += data.length;
        void hasAlpha;
    }));
    const { EXTTextureWebP, EXTMeshoptCompression } = req('@gltf-transform/extensions');
    doc.createExtension(EXTTextureWebP).setRequired(true);
    if (k < 1) await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: .55, error: .0006, lockBorder: true }));
    await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeTexcoord: 14, quantizeNormal: 10 }));
    doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
    await io.write(join(out, name + '.glb'), doc);
    console.log(name, 'texturas', (bytes / 1e6).toFixed(2), 'MB, total', ((await stat(join(out, name + '.glb'))).size / 1e6).toFixed(2), 'MB');
    void resample;
}
