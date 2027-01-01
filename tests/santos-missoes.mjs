import './santos-three.mjs';
import { fakeDom } from './santos-dom.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Scene, Vector3 } = await import('three');
const { Missions } = await import('../labs/santos-orla-3d/src/missoes.js');

const noop = () => {};
function game() {
    fakeDom();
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
    m.update(200);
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
    for (let i = 0; i < 30 && !m.saved; i++) m.update(1);
    assert.equal(m.stage, 0);
    assert.equal(m.app.settings.cash, undefined);
    const other = m.swimmer;
    assert.notEqual(other, s);
    m.app.goTo(other.x, other.z - 20, 0);
    m.update(0.05);
    m.act();
    m.update(1);
    p.z = m.shore.z;
    for (let i = 0; i < 30 && m.id; i++) m.update(1);
    assert.equal(m.app.settings.cash, 120);
    m.start('resgate');
    m.update(80);
    assert.equal(m.id, null);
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

test('Placa fria exige despiste, encontro a pé e comparação correta antes de pagar', () => {
    const m = game(), a = m.app;
    let choices;
    m.tape.say = (who, line, answers) => { choices = answers; };
    a.patrol = { active: false, state: {
        report(p, reason, level) { this.level = level; a.patrol.active = true; }
    } };
    m.start('placa');
    m.update(.05);
    assert.equal(a.patrol.active, false);
    a.driver.car.v = 8;
    m.update(.05);
    assert.equal(a.patrol.state.level, 2);
    assert.equal(m.target, null);
    a.patrol.active = false;
    m.update(.05);
    const t = m.target;
    a.goTo(t.x, t.z, 0);
    m.update(.05);
    assert.equal(m.action, '');
    a.driver.exit();
    m.update(.05);
    assert.equal(m.action, 'Comparar fotos');
    m.act();
    choices[0][1]();
    assert.equal(a.driver.cash, 0);
    choices[0][1]();
    choices[1][1]();
    const send = choices[0][1];
    send();
    send();
    assert.equal(a.driver.cash, 220);
    assert.equal(a.player.pickup, null);
    assert.equal(m.id, null);
    assert.equal(a.settings.completed.placa, true);
});

test('Maré de vidro exige escuta na distância certa e muda a perseguição e o final conforme a escolha', () => {
    for (const assault of [true, false]) {
        const m = game();
        const a = m.app;
        let responses;
        m.tape.say = (person, line, options) => { responses = options; };
        a.world.parts = { life: { startle: noop } };
        a.patrol = { active: false, state: { report(p, label, level) {
            assert.equal(level, 2);
            a.patrol.active = true;
        } } };
        a.player.speed = 0;
        const talk = i => {
            a.goTo(m.target.x, m.target.z - 3, 0);
            m.update(.05);
            m.act();
            responses[i][1]();
        };
        m.start('mare');
        talk(0);
        a.goTo(m.target.x, m.target.z - 8, 0);
        m.update(5);
        assert.equal(m.stage, 1);
        a.goTo(m.target.x, m.target.z - 14, Math.PI);
        m.update(5);
        assert.equal(m.stage, 1);
        a.player.look = 0;
        m.update(3.9);
        assert.equal(m.stage, 1);
        m.update(.11);
        assert.equal(m.stage, 2);
        talk(Number(assault));
        assert.equal(a.patrol.active, assault);
        assert.equal(m.stage, 3);
        if (assault) {
            a.goTo(m.target.x, m.target.z - 1, 0);
            m.update(.1);
            assert.equal(m.action, '');
            a.patrol.active = false;
        }
        talk(0);
        assert.equal(m.id, null);
        assert.equal(a.driver.cash, assault ? 140 : 260);
        assert.equal(a.settings.mare[assault ? 'bolsa' : 'torneio'], true);
        assert.equal(a.player.pickup, null);
    }
});

test('retomar o resgate no mar conserva a boia sem depender do lançamento anterior', () => {
    const m = game();
    m.start('resgate');
    m.stage = 2;
    m.update(.05);
    assert.equal(m.ring.position.x, m.swimmer.x);
    assert.equal(m.ring.position.z, m.swimmer.z);
    assert.ok(Number.isFinite(m.ring.position.y));
});
