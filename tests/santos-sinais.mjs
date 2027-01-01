import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CANALS, SECTOR_COUNT, sectorOf } from '../labs/santos-orla-3d/src/config.js';

// O atlas dos focos só precisa de um contexto 2D que aceite os traços.
const pen = new Proxy({}, { get: () => () => {}, set: () => true });
globalThis.document = { createElement: () => ({ getContext: () => pen }) };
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
        // Nos canais entra o par do ciclista: 13 focos por coluna, em vez de 11.
        const per = here.map((j) => CANALS.some((c) => Math.abs(c.x - j.x) < 36) ? 13 : 11);
        assert.equal(mesh.count, per.reduce((n, p) => n + p * 2, 0));
        const cells = mesh.geometry.getAttribute('aCell').array;
        here.forEach((j, index) => {
            const first = per.slice(0, index).reduce((n, p) => n + p * 2, 0);
            // Um milissegundo antes e depois de cada mudança do ciclo de 75 segundos.
            for (const edge of [44, 48, 50, 68, 73, 75]) for (const dt of [-0.001, 0.001]) {
                const t = 300 + j.x / 16.5 + edge + dt;
                signals.update(t);
                const version = mesh.instanceColor.version;
                signals.update(t);
                assert.equal(mesh.instanceColor.version, version, 'não reenviar cores inalteradas');
                for (const start of [first, first + per[index]]) {
                    // Dois faróis no braço, um repetidor e o par do pedestre.
                    for (let k = 0; k < 9; k++) assert.equal(lit(start + k), k % 3 === 2 - carLight(j, t));
                    const phase = (edge + dt) % 75;
                    const walk = phase >= 50 && phase < 68;
                    const blink = phase >= 68 && phase < 73 && t % 1 >= 0.5;
                    assert.equal(lit(start + 9), !walk && !blink);
                    assert.equal(lit(start + 10), walk);
                    if (walk) assert.equal(cells[start + 10], 3 + Math.ceil(68 - phase), 'contagem regressiva');
                    if (per[index] === 13) {
                        assert.equal(lit(start + 11), !walk && !blink);
                        assert.equal(lit(start + 12), walk);
                    }
                }
            }
        });
    }
});
