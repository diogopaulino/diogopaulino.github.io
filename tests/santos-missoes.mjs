import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Scene, Vector3 } = await import('three');
const { Missions } = await import('../labs/santos-orla-3d/src/missoes.js');

const noop = () => {};
function game() {
    const stub = () => ({ querySelector: stub, addEventListener: noop, close: noop });
    globalThis.document = { getElementById: stub };
    const app = {
        camera: { position: new Vector3() }, scene: new Scene(),
        ui: { els: { hud: { dataset: {} }, toast: {} }, setAction: noop, toast: noop, setHint: noop },
        player: { space: { nearest: () => null }, y: 1, yaw: 0 },
        driver: {
            cash: 0, exit() { this.car = null; }, enter(car) { this.car = car; },
            traffic: { startCar: x => ({ dir: 1, x, v: 0, impact: 0 }) }
        },
        settings: {}, input: { clear: noop }, aim: { clear: noop }, rig: {},
        city: { dropTour: noop, voice: {} }, race: { stop: noop }, audio: { chime: noop },
        world: { arrive: noop, ocean: { surfaceAt: () => 0 } },
        goTo(x, z, look) { Object.assign(this.player, { x, z, look }); },
        saveSettings: noop, dismissCoach: noop, syncBikeUi: noop, applyMode: noop
    };
    return new Missions(app);
}

test('última balsa exige parada na pista certa e só desconta uma vez por contato', () => {
    const m = game();
    m.start('expresso');
    const c = m.app.driver.car;
    m.update(1);
    assert.equal(m.elapsed, 0);
    c.v = 12;
    c.impact = 2;
    m.update(0.05);
    m.update(0.05);
    assert.ok(Math.abs(m.elapsed - 8.1) < 0.001);
    Object.assign(c, { x: m.target.x, impact: 0, v: 0, dir: -1 });
    m.update(1);
    assert.equal(m.stage, 0);
    c.dir = 1;
    for (let i = 0; i < 3; i++) {
        c.x = m.target.x;
        m.update(0.7);
        assert.equal(m.stage, i);
        m.update(0.1);
    }
    m.update(1);
    assert.equal(m.app.settings.cash, 180);
    m.start('expresso');
    m.app.driver.car.v = 1;
    m.update(180);
    assert.equal(m.id, null);
    assert.equal(m.app.settings.cash, 180);
});

test('resgate exige mira e chegada do banhista à areia, com limpeza no cancelamento', () => {
    const m = game();
    m.start('resgate');
    const p = m.app.player;
    const s = m.swimmer;
    assert.equal(m.action, '');
    m.app.goTo(s.x, s.z - 20, Math.PI);
    m.act();
    assert.equal(m.stage, 0);
    p.look = 0;
    m.update(0.05);
    m.act();
    m.update(1);
    assert.equal(m.stage, 2);
    const before = s.z;
    p.z = m.shore.z;
    m.update(1);
    assert.equal(before - s.z, 3);
    assert.equal(m.app.driver.cash, 0);
    for (let i = 0; i < 30; i++) m.update(1);
    assert.equal(m.app.settings.cash, 120);
    m.start('resgate');
    m.stop();
    assert.equal(p.pickup, null);
    assert.equal(m.ring.visible, false);
    assert.equal(m.app.scene.children.length, 1);
});

test('a segunda entrevista inédita dá bônus uma vez e a pista errada volta à entrevista', () => {
    const m = game();
    const t = m.tape;
    let answers;
    t.say = (_, __, choices) => { answers = choices; };
    const reply = i => answers[i][1]();
    for (const [path, total] of [[0, 160], [1, 520], [1, 780]]) {
        m.start('fita');
        m.update(0.05);
        m.act();
        reply(0);
        assert.equal(t.target.id, 'concha');
        t.choose();
        reply(path);
        t.interview();
        reply(1 - path);
        reply(0);
        assert.equal(m.stage, 2);
        reply(path);
        reply(0);
        assert.equal(m.id, null);
        assert.equal(m.app.settings.cash, total);
    }
    assert.deepEqual(m.app.settings.tape, { pinacoteca: true, farois: true });
});
