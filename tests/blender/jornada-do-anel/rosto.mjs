// Extrai cabeça, olhos e cílios CC0 da malha MakeHuman usada em Via Cássia.
// Rode da raiz com Node 22.15+ depois de materializar o GLB de Via Cássia.
import { registerHooks } from 'node:module';
import { readFile, writeFile } from 'node:fs/promises';

const vendor = new URL('../../../labs/shared/vendor/three-0.185.1/', import.meta.url);
registerHooks({
    resolve(name, context, next) {
        if (name === 'three') return next(new URL('build/three.module.min.js', vendor).href, context);
        if (name.startsWith('three/addons/')) return next(new URL(name.replace('three/addons/', 'examples/jsm/'), vendor).href, context);
        return next(name, context);
    }
});

const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
const { Vector3, Matrix3 } = await import('three');
const input = await readFile(new URL('../../../labs/via-cassia/assets/aulo.glb', import.meta.url));
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const { scene } = await loader.parseAsync(input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength), '');
scene.updateMatrixWorld(true);

const data = { asset: { version: '2.0', generator: 'Jornada do Anel, a partir da malha CC0 de Via Cássia' },
    scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [], buffers: [] };
const chunks = [];
let size = 0;

function accessor(values, count, type, componentType, target, bounds) {
    const buffer = Buffer.from(values.buffer, values.byteOffset, values.byteLength);
    const view = data.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: buffer.length, target }) - 1;
    const padding = (4 - buffer.length % 4) % 4;
    chunks.push(buffer, Buffer.alloc(padding));
    size += buffer.length + padding;
    return data.accessors.push({ bufferView: view, componentType, count, type, ...bounds }) - 1;
}

const v = new Vector3();
const faceY = 1.678; // base do maxilar no referencial de Via Cássia
const neckY = 1.61;
const headZ = .055;

for (const name of ['pele', 'olhos', 'cilios']) {
    const model = scene.getObjectByName(name);
    const geometry = model.geometry;
    const { position, normal, uv } = geometry.attributes;
    const basis = new Matrix3().getNormalMatrix(model.matrixWorld);
    const points = [];
    for (let i = 0; i < position.count; i++) {
        model.getVertexPosition(i, v).applyMatrix4(model.matrixWorld);
        points.push(v.clone());
    }

    const vertices = new Map();
    const positions = [];
    const normals = [];
    const texcoords = [];
    const indices = [];
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < geometry.index.count; i += 3) {
        const triangle = [0, 1, 2].map(offset => geometry.index.getX(i + offset));
        if (name === 'pele' && triangle.some(index => points[index].y < neckY || Math.abs(points[index].x) > .14)) continue;
        for (const index of triangle) {
            if (!vertices.has(index)) {
                vertices.set(index, vertices.size);
                const { x, y, z } = points[index];
                const point = [x, y - faceY, z - headZ];
                for (let axis = 0; axis < 3; axis++) {
                    min[axis] = Math.min(min[axis], point[axis]);
                    max[axis] = Math.max(max[axis], point[axis]);
                }
                positions.push(...point);
                v.fromBufferAttribute(normal, index).applyNormalMatrix(basis);
                normals.push(v.x, v.y, v.z);
                // GLTFLoader already reads glTF's top-first texture convention.
                texcoords.push(uv.getX(index), uv.getY(index));
            }
            indices.push(vertices.get(index));
        }
    }
    const count = vertices.size;
    const mesh = data.meshes.push({ primitives: [{
        attributes: {
            POSITION: accessor(Float32Array.from(positions), count, 'VEC3', 5126, 34962, { min, max }),
            NORMAL: accessor(Float32Array.from(normals), count, 'VEC3', 5126, 34962),
            TEXCOORD_0: accessor(Float32Array.from(texcoords), count, 'VEC2', 5126, 34962)
        },
        indices: accessor(Uint16Array.from(indices), indices.length, 'SCALAR', 5123, 34963)
    }] }) - 1;
    data.scenes[0].nodes.push(data.nodes.push({ name, mesh }) - 1);
    console.log(name, count, 'vértices');
}
data.buffers.push({ byteLength: size });

const json = Buffer.from(JSON.stringify(data));
const jsonPadding = Buffer.alloc((4 - json.length % 4) % 4, 0x20);
const header = Buffer.alloc(20);
header.write('glTF');
header.writeUInt32LE(2, 4);
header.writeUInt32LE(header.length + json.length + jsonPadding.length + 8 + size, 8);
header.writeUInt32LE(json.length + jsonPadding.length, 12);
header.write('JSON', 16);
const binaryHeader = Buffer.alloc(8);
binaryHeader.writeUInt32LE(size, 0);
binaryHeader.write('BIN\0', 4);
await writeFile(new URL('../../../labs/jornada-do-anel/assets/elenco/rosto.glb', import.meta.url),
    Buffer.concat([header, json, jsonPadding, binaryHeader, ...chunks]));
