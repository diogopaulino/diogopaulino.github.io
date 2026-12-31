import './santos-three.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BASE, WEST, EAST, GATES, atSea, survivors, launch, drift, navigate, bearing } from '../labs/santos-orla-3d/src/navegacao.js';

const d = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

test('o bote acelera, vira, freia e dá ré dentro da raia em taxas de atualização diferentes', () => {
    for (const dt of [.05, 1 / 60, 1 / 120]) {
        const b = launch();
        const run = (sec, input) => {
            for (let t = 0; t < sec; t += dt) {
                navigate(b, input, dt, t, [], 0);
                assert.ok(atSea(b.x, b.z));
            }
        };
        run(4, { forward: 1 });
        assert.ok(b.v > 10 && d(b, BASE) > 24);
        const yaw = b.yaw;
        run(.6, { strafe: 1, forward: 1 });
        assert.ok(b.yaw < yaw);
        run(3, { jump: true });
        assert.equal(b.v, 0);
        run(4, { forward: -1 });
        assert.equal(b.v, -4);
        Object.assign(b, { x: WEST + .2, steer: 0, yaw: -Math.PI / 2, v: 13 });
        run(1, { forward: 1 });
        assert.ok(b.edge && b.x === WEST);
        assert.equal(atSea(EAST + .1, b.z), false);
        assert.equal(atSea(0, 0), false);
    }
});

test('o casco não atravessa boias ou náufragos, mesmo no limite de velocidade', () => {
    for (const target of [GATES[0], survivors()[0]]) {
        const b = { ...launch(), x: target.x - 4, z: target.z, v: 15, yaw: Math.PI / 2 };
        const crew = target === GATES[0] ? [] : [target];
        let hits = 0;
        for (let i = 0; i < 50; i++) {
            navigate(b, { forward: 1 }, .05, i / 20, crew, 0);
            if (b.impact > 0) hits++;
            assert.ok(d(target, b) >= (crew.length ? 3.49 : 3.11));
        }
        assert.equal(hits, 1);
    }
});

test('a deriva é reproduzível ao retomar e mantém ambos os coletes na área de busca', () => {
    const crew = survivors(), copy = survivors();
    for (let t = 0; t <= 600; t++) {
        drift(crew, t);
        for (const p of crew) assert.ok(atSea(p.x, p.z));
    }
    drift(copy, 600);
    assert.deepEqual(copy, crew);
    const b = launch();
    assert.equal(bearing(b, survivors()[0]), 'Em frente');
    assert.match(bearing({ ...b, yaw: 0 }, crew[0]), /←/);
    assert.match(bearing({ ...b, yaw: 2 }, crew[0]), /→/);
});

test('o bote nunca permanece no centro de uma boia ao retomar', () => {
    const b = { ...launch(), x: GATES[0].x, z: GATES[0].z };
    navigate(b, {}, 1 / 60, 0, [], 0);
    assert.ok(d(b, GATES[0]) >= 3.11);
});

test('o rádio dá duas escolhas, o resgate exige desacelerar e a penalidade afeta o prêmio', async () => {
    const { Baia } = await import('../labs/santos-orla-3d/src/baia.js');
    for (const solo of [false, true]) for (const penalty of [0, 5]) {
        let options, cash = 0;
        const m = {
            app: { settings: {}, audio: { chime() {} } },
            stage: 0, finish: value => { cash += value; },
            tape: { say: (_, text, choices) => { options = choices; }, close() {} }
        };
        const rescue = Object.assign(new Baia(m), {
            craft: launch(), crew: survivors(), display() {}, step() {}, count: 0, wait: 0,
            elapsed: 117, delay: penalty
        });
        rescue.radio();
        assert.equal(options.length, 1);
        const approach = () => {
            Object.assign(rescue.craft, { ...rescue.target, v: 4 });
            for (let i = 0; i < 40; i++) rescue.update(.05);
            assert.equal(rescue.wait, 0);
            rescue.craft.v = 0;
            rescue.thrust = true;
            for (let i = 0; i < 40; i++) rescue.update(.05);
            assert.equal(rescue.wait, 0);
            rescue.thrust = false;
            for (let i = 0; i < 29; i++) rescue.update(.05);
        };
        approach();
        assert.equal(rescue.count, 1);
        assert.equal(options.length, 2);
        options[Number(solo)][1]();
        if (!solo) approach();
        assert.equal(m.stage, 2);
        assert.equal(cash, 0);
        assert.equal(rescue.target, BASE);
        approach();
        assert.equal(cash, (solo ? 180 : 320) + (penalty ? 0 : 80));
        assert.deepEqual(m.app.settings.baia, solo ? { equipe: true } : { familia: true });
    }
});

test('ao entrar direto no bote a câmera acompanha o leme e permite olhar para os lados', async () => {
    const { Player } = await import('../labs/santos-orla-3d/src/player.js');
    const b = launch();
    const pilot = Object.assign(Object.create(Player.prototype), {
        root: {}, mesh: { rotation: {} }, sync() {}
    });
    pilot.reset(b.x, b.z, b.yaw);
    b.yaw += 1.35;
    b.v = 8;
    const advance = n => { for (let i = 0; i < n; i++) pilot.drive(b, .05); };
    advance(20);
    assert.ok(pilot.root.visible && Math.abs(pilot.look - b.yaw) < .01);
    pilot.turnLook(1.3);
    const side = pilot.look;
    advance(10);
    assert.equal(pilot.look, side);
    advance(30);
    assert.ok(Math.abs(pilot.look - b.yaw) < .01);
    pilot.drive({ ...b, boat: false }, 0);
    assert.equal(pilot.root.visible, false);
});
