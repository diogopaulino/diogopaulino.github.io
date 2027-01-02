import './santos-three.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { warpZ } from '../labs/santos-orla-3d/src/config.js';
import { advanceLine, planLine, vendorAt } from '../labs/santos-orla-3d/src/fila.js';

const cart = { x: -1289, z: 111, sells: 'pastel', ry: .117 };
const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('atendente acompanha o giro, mantendo o corpo atrás da caixa e fora do cartaz de sorvete', () => {
    for (const sells of ['sorvete', 'pastel', 'milho', 'bebida']) for (const ry of [0, Math.PI / 3, Math.PI]) {
        const { x, z } = vendorAt({ ...cart, sells, ry });
        const dx = x - cart.x, dz = z - warpZ(cart.x, cart.z);
        assert.ok(dx * Math.sin(ry) + dz * Math.cos(ry) < -.76);
        if (sells === 'sorvete') assert.ok(dx * Math.cos(ry) - dz * Math.sin(ry) > .3);
    }
});

test('a fila evita obstáculos e desiste se não há passagem para retirar o pedido', () => {
    assert.equal(planLine(cart, 4, () => false), null);
    const obstacle = planLine(cart, 4, () => true).line[2];
    const q = planLine(cart, 4, (x, z) => gap({ x, z }, obstacle) > .43);
    assert.ok(q.people.length >= 2);
    for (const point of q.line) assert.ok(gap(point, obstacle) > .43);
});

test('a fila avança em ordem sem saltos, colisões ou dependência da taxa de quadros', () => {
    for (const hz of [30, 60, 120]) for (const seed of [2, 3, 4, 5, 6, 7]) {
        const q = planLine(cart, seed, () => true);
        assert.equal(q.people.length, 3 + seed % 3);
        for (let i = 0; i < 83 * hz; i++) {
            const old = q.people.map(p => ({ x: p.x, z: p.z }));
            advanceLine(q, 1 / hz);
            for (const p of q.people) {
                assert.ok(gap(old[p.i], p) < 1.121 / hz);
                assert.equal(p.target < 0, p.i < q.done);
                for (let j = 0; j < p.i; j++) assert.ok(gap(p, q.people[j]) > .62);
            }
        }
        assert.equal(q.done, q.people.length);
        for (const p of q.people) assert.ok(gap(p, q.exits[p.i]) < .002);
    }
});

test('um jogador no caminho impede a passagem e a saída volta a acontecer quando ele sai', () => {
    const q = planLine(cart, 3, () => true);
    const a = q.line[0], b = q.exits[0];
    const player = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
    for (let i = 0; i < 900; i++) advanceLine(q, 1 / 30, player);
    assert.ok(gap(q.people[0], player) >= .57);
    assert.equal(q.done, 1);
    for (let i = 0; i < 300; i++) advanceLine(q, 1 / 30);
    assert.ok(gap(q.people[0], b) < .002);
});
