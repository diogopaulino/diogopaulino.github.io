import './santos-three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';

const { BEDS, SPECIES_NAMES, speciesKit } = await import('../labs/santos-orla-3d/src/especies.js');

test('cada canteiro combina espécies que existem', () => {
    assert.equal(BEDS.length, 8);
    for (const { core, edge, gap } of BEDS) {
        assert.ok(SPECIES_NAMES.includes(core), core);
        assert.ok(SPECIES_NAMES.includes(edge), edge);
        assert.ok(gap > 0.3 && gap < 1.2);
    }
});

test('as malhas são válidas e a de longe custa bem menos que a de perto', () => {
    for (const name of SPECIES_NAMES) {
        const { geometry, height, radius } = speciesKit(name, 3, true);
        const { near } = geometry.userData;
        for (const g of [geometry, near]) {
            const { array } = g.attributes.position;
            assert.ok(array.every(Number.isFinite), name);
            const max = g.index.array.reduce((a, b) => Math.max(a, b), 0);
            assert.ok(max < g.attributes.position.count, name);
            g.computeBoundingBox();
            assert.ok(g.boundingBox.min.y > -0.35, `${name} entra no chão: ${g.boundingBox.min.y}`);
            assert.ok(g.boundingBox.max.y < height + 1.6, `${name}: ${g.boundingBox.max.y} > ${height}`);
        }
        assert.ok(geometry.index.count < near.index.count * 0.45, name);
        assert.ok(radius > 0);
    }
});
