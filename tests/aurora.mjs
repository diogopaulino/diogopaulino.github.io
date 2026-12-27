// Física das cortinas do Aurora Flow. Execute: node --test tests/aurora.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CURTAINS, POINTS, createCurtains, windSpeed } from '../labs/aurora-flow/curtains.js';

const VIEW = { kp: 4, zenith: 0, spread: 0.88 };
const WEST = [-0.2, 0.3, 0.93];
const EAST = [0.05, 0.3, 0.95];

function run(curtains, seconds, fps, view = VIEW) {
    for (let i = 0; i < Math.round(seconds * fps); i++) curtains.update(1 / fps, view);
}
const reach = curtains => curtains.pull.reduce((top, v) => Math.max(top, Math.abs(v)), 0);
const energy = curtains => curtains.points.reduce((sum, v, i) => (i % 4 === 3 ? sum + v : sum), 0);

test('vento solar cresce com o Kp', () => {
    assert.equal(windSpeed(0), 330);
    assert.ok(Math.abs(windSpeed(9) - 937.68) < 0.01);
});

test('arrasto dá o mesmo resultado a 30, 60 e 120 quadros por segundo', () => {
    const [slow, normal, fast] = [30, 60, 120].map(fps => {
        const curtains = createCurtains();
        curtains.update(0, VIEW);
        curtains.drag(WEST, EAST);
        run(curtains, 1, fps);
        return curtains;
    });
    assert.ok(reach(normal) > 0.02);
    for (const other of [slow, fast]) {
        const gap = normal.pull.reduce((top, v, i) => Math.max(top, Math.abs(v - other.pull[i])), 0);
        assert.ok(gap < 0.03, `diferença de ${gap}`);
    }
});

test('cortina solta volta ao repouso', () => {
    const curtains = createCurtains();
    curtains.update(0, VIEW);
    curtains.drag(WEST, EAST);
    assert.ok(reach(curtains) > 0.1);
    run(curtains, 25, 60);
    assert.equal(reach(curtains), 0);
});

test('arrasto extremo continua limitado', () => {
    const curtains = createCurtains();
    curtains.update(0, VIEW);
    for (let i = 0; i < 400; i++) {
        curtains.drag(i % 2 ? WEST : [0.9, 0.02, 0.1], i % 3 ? EAST : [-0.9, -0.4, 0.1]);
        curtains.update(1 / 60, { ...VIEW, held: true });
    }
    assert.ok(curtains.points.every(Number.isFinite));
    assert.ok(reach(curtains) < 8, `alcance de ${reach(curtains)}`);
});

test('surto acende e apaga', () => {
    const curtains = createCurtains();
    curtains.update(0, VIEW);
    assert.equal(energy(curtains), 0);
    curtains.pulse(EAST);
    run(curtains, 0.2, 60);
    assert.ok(energy(curtains) > 1);
    run(curtains, 6, 60);
    assert.equal(energy(curtains), 0);
});

test('mais vento acende mais cortinas, e a coroa não gera valores inválidos', () => {
    const count = view => {
        const curtains = createCurtains();
        run(curtains, 0.5, 60, view);
        assert.equal(curtains.points.length, CURTAINS * POINTS * 4);
        assert.ok(curtains.points.every(Number.isFinite));
        return curtains.active;
    };
    assert.ok(count({ ...VIEW, kp: 0 }) < count({ ...VIEW, kp: 8 }));
    count({ kp: 9, zenith: 1, spread: 0.3 });
});
