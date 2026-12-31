/**
 * Canais 1–7 dentro da cidade: água contínua até o limite do mapa, nenhum prédio
 * sobre a calha nem sobre a avenida do canal, árvores das margens fora da água.
 */
import './santos-three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const SRC = '../labs/santos-orla-3d/src/';
const { CANALS } = await import(SRC + 'config.js');
const { bankTrees, canalDistance, canalX, endOf, frontOf, openSpans, stations } = await import(SRC + 'canais.js');
const { BUILDINGS } = await import(SRC + 'city.js');

/** Contorno desenhado: o do OSM onde existe, senão o retângulo. Pontos a cada metro. */
function outline(b) {
    const o = b.osm?.outline;
    const ring = o && !b.first
        ? Array.from({ length: o.length / 2 }, (_, i) => [o[i * 2] / 10, o[i * 2 + 1] / 10])
        : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [u * b.w / 2, v * b.d / 2]);
    const cs = Math.cos(b.ry), sn = Math.sin(b.ry);
    return ring.flatMap(([x, z], i) => {
        const [x1, z1] = ring[(i + 1) % ring.length];
        const n = Math.max(1, Math.ceil(Math.hypot(x1 - x, z1 - z)));
        return Array.from({ length: n }, (_, k) => {
            const u = x + (x1 - x) * k / n, v = z + (z1 - z) * k / n;
            return [b.x + cs * u + sn * v, b.z - sn * u + cs * v];
        });
    });
}

test('os sete canais têm água por mais de 370 m dentro da cidade', () => {
    assert.equal(CANALS.length, 7);
    for (const c of CANALS) {
        const open = openSpans(c).reduce((sum, [a, b]) => sum + b - a, 0);
        assert.ok(open > 370, `${c.name}: ${open.toFixed(0)} m`);
        for (const [a, b] of openSpans(c)) for (const p of stations(c, a, b)) {
            assert.ok(p.h * 2 >= Math.min(c.inner, c.width) - 1e-6 && p.h * 2 <= Math.max(c.inner, c.width) + 1e-6);
        }
    }
});

test('nenhum prédio cobre canal ou a avenida dele', () => {
    const wrong = [];
    for (const b of BUILDINGS) for (const c of CANALS) {
        if (Math.abs(b.x - c.x) > 190 || b.osm?.type === 'roof') continue;
        const drawn = b.osm?.outline && !b.first;
        for (const [x, z] of outline(b)) {
            if (z > frontOf(c) || z < endOf(c)) continue;
            const free = drawn ? c.inner / 2 + 2 : c.free[x < canalX(c, z) ? 0 : 1] - 1;
            const gap = canalDistance(c, x, z);
            if (gap < free) { wrong.push(`${c.name}: ${b.name ?? b.i} a ${gap.toFixed(1)} m do eixo, z ${z.toFixed(0)}`); break; }
        }
    }
    assert.deepEqual(wrong, []);
});

test('árvores das margens ficam atrás da mureta e nenhuma na água', () => {
    const trees = bankTrees();
    assert.ok(trees.length > 150);
    for (const t of trees) for (const c of CANALS) {
        if (Math.abs(t.x - c.x) < 190) assert.ok(canalDistance(c, t.x, t.z) > c.inner / 2 + 1);
    }
});
