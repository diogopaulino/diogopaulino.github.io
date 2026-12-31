import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SECTOR_COUNT, sectorOf } from '../labs/santos-orla-3d/src/config.js';

const { Color } = await import('three');
const { createSignals, JUNCTIONS, carLight } = await import('../labs/santos-orla-3d/src/signals.js');

test('só há luzes nos setores com semáforos e a troca coincide com a regra do táxi', () => {
    const signals = createSignals();
    const mesh = signals.root.getObjectByName('semaforos');
    const color = new Color();
    const lit = (i) => {
        mesh.getColorAt(i, color);
        return Math.max(color.r, color.g, color.b) > 0.2;
    };
    const lights = JUNCTIONS.filter((j) => j.signal);
    assert.ok(lights.length);
    for (let sector = 0; sector < SECTOR_COUNT; sector++) {
        const here = lights.filter((j) => sectorOf(j.x) === sector);
        signals.setHole(sector, sector);
        assert.equal(mesh.count, here.length * 22);
        here.forEach((j, index) => {
            // Um milissegundo antes e depois de cada mudança do ciclo de 75 segundos.
            for (const edge of [44, 48, 50, 68, 73, 75]) for (const dt of [-0.001, 0.001]) {
                const t = 300 + j.x / 16.5 + edge + dt;
                signals.update(t);
                const version = mesh.instanceColor.version;
                signals.update(t);
                assert.equal(mesh.instanceColor.version, version, 'não reenviar cores inalteradas');
                for (const start of [index * 22, index * 22 + 11]) {
                    // Dois faróis no braço, um repetidor e o par do pedestre.
                    for (let k = 0; k < 9; k++) assert.equal(lit(start + k), k % 3 === 2 - carLight(j, t));
                    const phase = (edge + dt) % 75;
                    const walk = phase >= 50 && phase < 68;
                    const blink = phase >= 68 && phase < 73 && t % 1 >= 0.5;
                    assert.equal(lit(start + 9), !walk && !blink);
                    assert.equal(lit(start + 10), walk);
                }
            }
        });
    }
});
