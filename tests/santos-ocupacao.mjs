import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SECTOR_ORIGIN, SECTOR, sectorOf } from '../labs/santos-orla-3d/src/config.js';
import { canReach, createSpace, SolidMap, DAY } from '../labs/santos-orla-3d/src/space.js';

test('até os postes de raio 14 cm ocupam a grade, inclusive na borda da célula', () => {
    const map = new SolidMap(0, { width: 6, z0: 0, z1: 6 });
    for (const offset of [0, 0.001, 0.063, 0.125, 0.249]) {
        map.cells.fill(0);
        const x = 3 + offset;
        const z = 3 - offset;
        map.fill({ x, z, r: 0.14 });
        for (let k = 0; k < 16; k++) {
            const a = Math.PI * k / 8;
            assert.ok(map.hit(x + Math.cos(a) * 0.139, z + Math.sin(a) * 0.139, 0.001));
        }
        assert.equal(map.hit(x - 0.5, z, 0.05), false);
    }
});

test('na emenda dos setores, guarda-sol recolhido libera a passagem e poste continua sólido', () => {
    const x0 = SECTOR_ORIGIN + 20 * SECTOR;
    const map = new SolidMap(x0, { width: SECTOR, z0: 0, z1: 20 });
    const world = createSpace(new Map([[sectorOf(x0), { space: map }]]));
    const x = x0 + SECTOR - 0.02;
    map.fill({ x, z: 9, r: 0.14 });
    map.on(DAY, (m) => m.fill({ x, z: 12, r: 0.14 }));
    for (const night of [false, true, false]) {
        world.night = night;
        assert.ok(world.solid(x + 0.1, 9, 0.25));
        assert.equal(world.solid(x + 0.1, 12, 0.25), !night);
        assert.equal(world.solid(x + 0.1, 10.5, 0.25), false);
    }
});

test('interações curtas não alcançam o outro lado do poste nem da parede', () => {
    const map = new SolidMap(-5);
    const space = createSpace(new Map([[sectorOf(0), { space: map }]]));
    map.fill({ x: 0, z: 1.5, r: .14 });
    map.fill({ x0: 1.5, x1: 1.6, z0: -1, z1: 1 });
    assert.equal(canReach(space, 0, 0, 0, 3), false);
    assert.equal(canReach(space, 0, 0, 3, 0), false);
    assert.equal(canReach(space, 0, 0, 0, -3), true);
});
