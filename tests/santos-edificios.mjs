import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Vector3 } = await import('three');
const { REAL } = await import('../labs/santos-orla-3d/src/orla-real.js');
const { EDIFICIOS } = await import('../labs/santos-orla-3d/src/edificios-osm.js');
const { HORIZONTE } = await import('../labs/santos-orla-3d/src/horizonte.js');
const { BUILDINGS, createCity } = await import('../labs/santos-orla-3d/src/city.js');
const { streetNumber } = await import('../labs/santos-orla-3d/src/fachadas.js');

test('o cruzamento usa uma única vez cada ID e respeita as medidas das pegadas', () => {
    const seen = new Set();
    for (const [i, osm] of Object.entries(EDIFICIOS)) {
        const o = i * 7;
        assert.ok(o >= 0 && o < REAL.buildings.length && !seen.has(osm.id));
        seen.add(osm.id);
        if (osm.height) assert.equal(osm.height, REAL.buildings[o + 5] / 10);
        if (!osm.outline) continue;
        const pts = osm.outline;
        assert.ok(pts.length >= 6 && pts.length % 2 === 0);
        let area = 0;
        for (let k = 0; k < pts.length; k += 2) {
            const next = (k + 2) % pts.length;
            for (let d = 0; d < 2; d++) assert.ok(Math.abs(pts[k + d]) <= REAL.buildings[o + 2 + d] / 2 + 2);
            area += pts[k] * pts[next + 1] - pts[k + 1] * pts[next];
        }
        assert.ok(area > 0, 'anel em sentido anti-horário');
    }
    assert.equal(seen.size, 707);
    assert.equal(BUILDINGS.filter((b) => b.osm).length, 692);
    assert.equal(BUILDINGS.filter((b) => b.known).length, 470);
});

test('não inventa placas, inclinações ou torres sobre casas e coberturas abertas', () => {
    assert.equal(streetNumber(-1), undefined);
    assert.equal(BUILDINGS.find((b) => b.i === 582).numero, undefined, 'fontes divergem');
    for (const b of BUILDINGS) {
        assert.ok(b.floors > 0 && Number.isInteger(b.floors) && b.h > 0);
        if (b.lean) assert.ok(b.fixo);
        if (b.osm?.type === 'roof') assert.equal(b.floors, 1);
        if (['house', 'detached', 'semidetached_house'].includes(b.osm?.type) && !b.known) assert.ok(b.floors <= 2);
        if (REAL.buildingNames[b.i]) assert.ok(b.name);
        if (b.heightSource === 'height') assert.equal(b.h, b.osm.height);
        if (b.retrato) assert.equal(b.tint, b.retrato(b).wall);
    }
});

test('a orla inteira cabe em dois lotes e o contorno volta ao sair de um setor detalhado', () => {
    const irregular = BUILDINGS.filter((b) => b.osm?.outline);
    assert.equal(irregular.length, 227);
    for (const id of ['low', 'medium', 'high']) {
        const city = createCity({ id });
        const mesh = city.root;
        assert.equal(mesh.children.length, 1);
        assert.equal(city.count, BUILDINGS.length);
        const reach = { low: 650, medium: 900, high: 1300 }[id];
        const far = HORIZONTE.filter((v, k) => k % 7 === 1 && -v <= reach).length;
        assert.equal(mesh.count + irregular.length, city.count + far);
        const g = mesh.getObjectByName('contornosOSM').geometry;
        const idx = g.index.array;
        const initial = idx.slice();
        const hidden = [irregular.find((b) => b.first)];
        city.cover(hidden, true);
        assert.ok(idx.some((v, k) => v !== initial[k]));
        city.cover(hidden, false);
        assert.deepEqual(idx, initial);
        if (id !== 'high') continue;
        // Cada triângulo deve olhar para a normal declarada, inclusive nos telhados côncavos.
        const point = (i) => new Vector3().fromBufferAttribute(g.attributes.position, i);
        for (let k = 0; k < idx.length; k += 3) {
            const a = point(idx[k]);
            const n = new Vector3().fromBufferAttribute(g.attributes.normal, idx[k]);
            const face = point(idx[k + 1]).sub(a).cross(point(idx[k + 2]).sub(a));
            assert.ok(face.dot(n) > 0, 'triângulo invertido ou degenerado');
        }
    }
});
