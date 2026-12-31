import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const S = '../labs/santos-orla-3d/src/';
const { Scene, Vector3 } = await import('three');
const { Missions } = await import(S + 'missoes.js');
const { Rua } = await import(S + 'rua.js');
const { Fuga, openRun } = await import(S + 'fuga.js');
const { spotById } = await import(S + 'catalogo.js');
const { CANALS, unwarpZ, warpZ } = await import(S + 'config.js');

const noop = () => {};
function game() {
    const stub = () => ({ querySelector: stub, addEventListener: noop, close: noop });
    globalThis.document = { getElementById: stub };
    const app = {
        mode: 'tourist', coachT: -1, camera: { position: new Vector3() }, scene: new Scene(),
        ui: { els: { hud: { dataset: {} }, toast: {} }, setAction: noop, toast: noop, setHint: noop },
        player: { space: { solid: () => false, nearest: (x, z) => [x, z] }, y: 1, yaw: 0, look: 0 },
        driver: {
            cash: 0, exit() { this.car = app.player.vehicle = null; }, enter(car) { this.car = app.player.vehicle = car; },
            traffic: { cars: [], startCar: (x, dir) => ({ dir, x, z: 0, v: 0, vx: 0, yaw: Math.PI / 2, impact: 0, len: 4.4, wid: 1.8 }) }
        },
        settings: {}, input: { clear: noop }, aim: { clear: noop }, rig: { phase: 'walk' }, robbery: { reset: noop },
        city: { dropTour: noop, voice: {} }, race: { stop: noop }, audio: { chime: noop, concert() { app.played = true; } },
        world: { arrive: noop, ocean: { surfaceAt: () => 0 }, parts: { life: {
            startle: noop, forEachTarget(fn) { app.crowd?.forEach(q => fn(q)); }, hit(body) { body.fall = {}; return true; }
        } } },
        patrol: { active: false, state: { level: 0, report(p, reason, level) { this.level = level; app.patrol.active = true; } } },
        goTo(x, z, look) { this.missions.stop(); this.walk(x, z, look); },
        walk(x, z, look) { Object.assign(this.player, { x, z, look }); },
        saveSettings: noop, dismissCoach: noop, syncBikeUi: noop, applyMode: noop
    };
    app.missions = new Missions(app);
    app.street = new Rua(app);
    app.missions.tape.say = (who, text, options) => { app.options = options; };
    return app;
}
const visit = (a, id) => { const s = spotById(id); a.walk(s.x, s.z, 0); a.missions.update(.05); };
const answer = (a, i = 0) => { a.missions.act(); a.options[i][1](); };

function untilChoice(a) {
    const m = a.missions;
    m.start('retreta');
    visit(a, 'canais');
    answer(a);
    assert.equal(m.stage, 1);
    assert.equal(m.target, null, 'a charada não marca o radar');
    visit(a, 'leao');
    m.act();
    assert.equal(m.stage, 1, 'o leão não é a resposta');
    visit(a, 'onca');
    answer(a);
    assert.equal(m.stage, 2);
    m.target.body = {};
    a.walk(m.target.x, m.target.z, 0);
    m.update(.05);
    a.options[0][1]();
    assert.equal(m.stage, 3);
    visit(a, 'fonte-sapo');
    answer(a);
    assert.equal(a.patrol.state.level, 2);
    m.update(.05);
    assert.equal(m.stage, 4);
    a.patrol.active = false;
    m.update(.05);
    assert.equal(m.stage, 5);
    visit(a, 'canhao');
    m.act();
}

test('a Retreta vai das charadas aos dois finais e paga uma vez cada um', () => {
    const a = game(), m = a.missions;
    untilChoice(a);
    a.options[0][1]();
    assert.equal(m.stage, 6);
    assert.equal(a.driver.car.dir, -1);
    a.driver.exit();
    visit(a, 'concha');
    m.act();
    const hear = a.options[0][1];
    hear();
    hear();
    assert.equal(a.driver.cash, 380);
    assert.ok(a.played);
    assert.equal(m.id, null);
    assert.equal(a.player.pickup, null);
    untilChoice(a);
    a.options[1][1]();
    visit(a, 'deck');
    answer(a);
    assert.equal(a.driver.cash, 880);
    assert.deepEqual(a.settings.retreta, { stage: 0, concha: true, cofre: true });
});

test('a entrega atrasada ainda vale, por menos', () => {
    const a = game(), m = a.missions;
    untilChoice(a);
    a.options[0][1]();
    a.driver.exit();
    m.update(331);
    visit(a, 'concha');
    answer(a);
    assert.equal(a.driver.cash, 240);
});

test('a dica vem antes da marca no radar, e a missão interrompida volta ao capítulo', () => {
    const a = game(), m = a.missions;
    const said = [];
    a.ui.toast = t => said.push(t);
    m.start('retreta');
    visit(a, 'canais');
    answer(a);
    m.update(46);
    assert.match(said.at(-1), /Dani/);
    assert.equal(m.target, null);
    m.update(55);
    m.update(.05);
    assert.equal(m.target.x, spotById('onca').x);
    m.stop();
    m.start('retreta');
    assert.equal(m.stage, 1);
});

test('quem foge perde fôlego, não atravessa obstáculo e só é pego a pé', t => {
    for (let seed = 1; seed <= 60; seed++) {
        let n = seed;
        t.mock.method(Math, 'random', () => (n = n * 16807 % 2147483647) / 2147483647);
        const a = game(), p = a.player;
        a.walk(-1500, warpZ(-1500, 42), Math.PI / 2);
        p.space.solid = (x, z) => x > -1470 && x < -1468 && unwarpZ(x, z) < 38;
        a.crowd = [-1478, -1456, -1450].map(x => ({ h: { object: { position: { x, z: warpZ(x, 42) } } } }));
        const f = new Fuga(a, { who: 'Ladrão' }, 1);
        f.actor.body = {};
        const speed = f.actor.speed;
        for (let i = 0; i < 300; i++) {
            p.x = f.actor.x - 20;
            assert.equal(f.update(.05), undefined);
            assert.equal(p.space.solid(f.actor.x, f.actor.z), false);
            for (const { h } of a.crowd) assert.ok(Math.hypot(h.object.position.x - f.actor.x, h.object.position.z - f.actor.z) > .5);
        }
        assert.ok(f.actor.speed < speed);
        assert.ok(f.actor.x > -1440, 'contornou o muro');
        a.walk(f.actor.x, f.actor.z, 0);
        p.vehicle = {};
        assert.equal(f.update(.05), undefined);
        p.vehicle = null;
        assert.equal(f.update(.05), 'pego');
        p.x += 200;
        assert.equal(new Fuga(a, {}, 1).update(.05), undefined);
    }
});

test('a fuga nunca começa rumo a um canal próximo', () => {
    for (let x = -2900; x < 2700; x += 20) {
        const dir = openRun(x);
        if (dir) assert.ok(!CANALS.some(c => (c.x - x) * dir > 0 && (c.x - x) * dir < 260), String(x));
    }
    assert.ok(openRun(-1500));
});

test('recuperar o celular paga uma vez e uma missão desmonta a cena', () => {
    const a = game(), r = a.street;
    a.walk(-1500, warpZ(-1500, 42), Math.PI / 2);
    r.wait = 0;
    r.update(.05);
    assert.ok(r.target);
    r.target.body = {};
    a.walk(r.target.x, r.target.z, 0);
    r.update(.05);
    r.update(.05);
    assert.equal(a.driver.cash, 60);
    assert.equal(r.target, null);
    r.update(10);
    assert.equal(a.player.pickup, null);
    r.wait = 0;
    a.walk(-1500, warpZ(-1500, 42), Math.PI / 2);
    r.update(.05);
    assert.ok(r.chase);
    a.missions.start('mare');
    assert.equal(r.chase, null);
    assert.equal(a.player.pickup.who, 'Lia');
});

test('por um triz soma a sequência e a batida zera', () => {
    const a = game(), r = a.street, t = a.driver.traffic;
    r.wait = 1e9;
    a.walk(0, 0, 0);
    const c = t.startCar(0, 1);
    Object.assign(c, { v: 18, vx: 18 });
    a.driver.enter(c);
    const pass = gap => {
        t.cars = [{ x: 0, z: 1.8 + gap, v: 8, dir: 1, len: 4.4, wid: 1.8 }];
        r.update(.05);
        t.cars[0].x = -20;
        for (let i = 0; i < 16; i++) r.update(.05);
    };
    pass(1.4);
    assert.equal(r.chain, 0, 'faixa vizinha normal não conta');
    pass(.4);
    pass(.4);
    assert.equal(r.chain, 2);
    r.update(5.1);
    assert.equal(a.driver.cash, 15);
    pass(.4);
    c.impact = 4;
    r.update(.05);
    c.impact = 0;
    r.update(6);
    assert.equal(a.driver.cash, 15);
});
