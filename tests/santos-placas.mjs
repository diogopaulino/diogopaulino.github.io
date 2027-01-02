import './santos-three.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const g = new Proxy({}, { get: (o, k) => o[k] ?? (() => ({ addColorStop() {} })), set: (o, k, v) => (o[k] = v, true) });
globalThis.document = { createElement: () => ({ width: 0, height: 0, getContext: () => g }) };
const { StaticBatch } = await import('../labs/santos-orla-3d/src/batch.js');

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test('a placa da Ilha das Palmas aproveita uma faixa livre menor que 160 × 100', () => {
    const batch = new StaticBatch();
    // Simula a chegada à ilha com o contorno cheio e duas placas de setores já desmontados.
    batch.skyline = [{ x: 0, y: batch.canvas.height, w: batch.canvas.width }];
    batch.vacant.push({ x: 20, y: 2, w: 224, h: 96 }, { x: 20, y: 100, w: 128, h: 100 });
    let draws = 0;
    const board = () => batch.sign(640, 400, 1.9, 1.19, () => draws++, { key: 'palmas-placa' });
    board();
    board();
    const slot = batch.signs.get('palmas-placa');
    assert.equal(draws, 1);
    assert.deepEqual([slot.x, slot.y, slot.w, slot.h], [20, 2, 153, 96]);
    assert.ok(batch.vacant.every(r => !overlap(slot, r)));
});

test('o atlas devolve o espaço dos trechos desmontados e nunca apaga placa em uso', () => {
    const batch = new StaticBatch();
    const warn = console.warn;
    let full = 0;
    console.warn = () => full++;
    const draws = new Map();
    const sign = key => batch.sign(300, 150, 1, .5, () => draws.set(key, (draws.get(key) || 0) + 1), { key });
    batch.pin(() => sign('kit'));
    const kit = batch.signs.get('kit');
    const live = [];
    // 60 trechos × 12 placas: dez vezes o que cabe no atlas, com três trechos montados por vez.
    for (let s = 0; s < 60; s++) {
        for (let i = 0; i < 12; i++) sign(`t${s}:${i}`);
        sign('repetida');
        live.push(batch.using);
        batch.using = new Set();
        if (live.length > 3) for (const spot of live.shift()) spot.refs--;
        const used = [kit, ...new Set(live.flatMap(set => [...set]))];
        for (let i = 0; i < used.length; i++) for (let j = i + 1; j < used.length; j++) {
            assert.ok(!overlap(used[i], used[j]), `trecho ${s}: placas sobrepostas`);
        }
    }
    console.warn = warn;
    assert.equal(full, 0);
    assert.equal(draws.get('kit'), 1);
    assert.equal(draws.get('repetida'), 1);
    assert.equal(batch.signs.get('kit'), kit);
});
