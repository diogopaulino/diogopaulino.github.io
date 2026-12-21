// node tests/compact-models.mjs — compara as malhas leves aos originais do acervo.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const models = new URL('../labs/shared/assets/models/', import.meta.url);
const pads = new URL('../labs/ps5-controller/assets/models/', import.meta.url);
const read = url => JSON.parse(readFileSync(url, 'utf8'));

function compare(original, light, totals) {
    for (const key of ['nodes', 'scenes', 'images', 'materials', 'textures', 'samplers']) {
        assert.deepEqual(light[key], original[key], key);
    }
    const primitives = file => file.meshes.flatMap(mesh => mesh.primitives);
    const count = file => primitives(file).reduce((n, p) => n + file.accessors[p.indices].count / 3, 0);
    assert.equal(primitives(original).length, primitives(light).length);
    assert.ok(count(light) > 0 && count(light) < count(original));
    for (const [i, part] of primitives(light).entries()) {
        const source = primitives(original)[i];
        assert.equal(part.material, source.material);
        const before = original.accessors[source.attributes.POSITION];
        const after = light.accessors[part.attributes.POSITION];
        const extent = Math.max(...before.max.map((x, i) => x - before.min[i]));
        for (const key of ['min', 'max']) {
            after[key].forEach((x, i) => assert.ok(Math.abs(before[key][i] - x) <= extent * .01 + 1e-6));
        }
        assert.equal(light.accessors[part.indices].count % 3, 0);
        for (const index of Object.values(part.attributes)) assert.equal(light.accessors[index].count, after.count);
    }
    totals.files++;
    totals.full += count(original);
    totals.light += count(light);
}

const shared = { files: 0, full: 0, light: 0, beforeBytes: 0, afterBytes: 0 };
for (const name of readdirSync(models)) {
    const folder = new URL(name + '/', models);
    if (!existsSync(new URL('low.gltf', folder))) continue;
    const original = read(new URL(name + '.gltf', folder));
    const light = read(new URL('low.gltf', folder));
    const bin = readFileSync(new URL(light.buffers[0].uri, folder));
    assert.equal(bin.length, light.buffers[0].byteLength);
    compare(original, light, shared);
    shared.beforeBytes += original.buffers[0].byteLength;
    shared.afterBytes += bin.length;
    function values(index) {
        const a = light.accessors[index];
        const v = light.bufferViews[a.bufferView];
        const Type = { 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }[a.componentType];
        return new Type(bin.buffer, bin.byteOffset + v.byteOffset, v.byteLength / Type.BYTES_PER_ELEMENT);
    }
    for (const p of light.meshes.flatMap(m => m.primitives)) {
        const n = light.accessors[p.attributes.POSITION].count;
        assert.ok(values(p.indices).every(i => i < n), name);
        for (const a of Object.values(p.attributes)) assert.ok(values(a).every(Number.isFinite), name);
        const normals = values(p.attributes.NORMAL);
        for (let i = 0; i < normals.length; i += 3) {
            const length = Math.hypot(normals[i], normals[i+1], normals[i+2]);
            assert.ok(Math.abs(length - 1) < .002, name + ' normal ' + length);
        }
    }
}
assert.equal(shared.files, 13);
console.log('Cenários', shared);

function glb(name) {
    const file = readFileSync(new URL(name, pads));
    assert.equal(file.readUInt32LE(8), file.length);
    const end = 20 + file.readUInt32LE(12);
    const data = JSON.parse(file.toString('utf8', 20, end));
    const images = data.images.map(img => {
        const v = data.bufferViews[img.bufferView];
        const start = end + 8 + (v.byteOffset || 0);
        return file.subarray(start, start + v.byteLength);
    });
    return { data, images, bytes: file.length };
}
const controllers = { files: 0, full: 0, light: 0, beforeBytes: 0, afterBytes: 0 };
for (const name of readdirSync(pads).filter(path => path.endsWith('-low.glb'))) {
    const full = glb(name.replace('-low.glb', '.glb'));
    const low = glb(name);
    compare(full.data, low.data, controllers);
    assert.deepEqual(low.images, full.images, 'Mapas incorporados em ' + name);
    assert.ok(low.bytes < full.bytes);
    controllers.beforeBytes += full.bytes;
    controllers.afterBytes += low.bytes;
}
assert.equal(controllers.files, 3);
console.log('Controles', controllers);
