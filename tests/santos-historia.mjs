import './santos-three.mjs';
import { fakeDom } from './santos-dom.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

fakeDom();
const S = '../labs/santos-orla-3d/src/';
const { Scene, PerspectiveCamera } = await import('three');
const { ACTS, BRIEF, CHAPTERS, DEBT, JOBS, RANKS, isOpen, nextChapter, rankOf } = await import(S + 'campanha.js');
const { SCENES, stepsOf } = await import(S + 'enredo.js');
const { SYMBOL } = await import(S + 'radar.js');
const { Missions } = await import(S + 'missoes.js');

const noop = () => {};
function game(cash = 100, completed = {}) {
    const gang = [];
    const app = {
        camera: new PerspectiveCamera(50, 390 / 844, .35, 1000), scene: new Scene(),
        ui: { els: { hud: { dataset: {} }, toast: {} }, setAction: noop, toast: noop, setHint: noop },
        player: { space: { nearest: (x, z) => [x, z], solid: () => false }, x: 0, z: 0, y: 1, yaw: 0, look: 0, speed: 0 },
        driver: { cash, exit: noop, traffic: {} },
        settings: { completed }, input: { clear: noop }, aim: { clear: noop }, rig: { reducedMotion: true },
        city: { dropTour: noop, voice: {} }, race: { stop: noop }, audio: { chime: noop },
        actionKit: { reset: noop }, brawl: { heal: noop, enlist(p) { p.flee.foe = true; } },
        patrol: { active: false, state: { report: noop } },
        world: { arrive: noop, ocean: { surfaceAt: () => 0 }, parts: { life: {
            rally(who, x, z, yaw, hp) { const p = { active: true, hp, flee: { x, z } }; gang.push(p); return p; },
            disband: noop, forEachTarget: noop, hit: noop
        } } },
        goTo(x, z, look) { Object.assign(this.player, { x, z, look }); },
        saveSettings: noop, syncBikeUi: noop, applyMode: noop
    };
    const m = app.missions = new Missions(app);
    m.tape.say = (who, text, options) => { app.options = options; };
    return { app, m, gang };
}
const reach = ({ app, m }, d = 2) => { Object.assign(app.player, { x: m.target.x - d, z: m.target.z }); m.update(.05); };
const knock = ({ m, gang }) => { for (const p of gang) p.fall = { dead: true }; m.update(.05); };

test('toda missão explica o porquê, os passos, a dica e tem marca no mapa', () => {
    const { m } = game();
    assert.deepEqual(m.list.map(o => o.id).sort(), [...CHAPTERS, ...JOBS].sort());
    for (const { id } of m.list) {
        const b = BRIEF[id];
        assert.ok(b.why.length > 40 && b.why.length < 190, id);
        assert.ok(b.todo.length === 3 && b.tip.keys && b.tip.touch && b.prize, id);
        assert.ok(SYMBOL[id], id);
    }
    for (const { id } of SCENES) assert.ok(stepsOf(id) > 1);
    assert.equal(RANKS.length, ACTS.length + 1);
});

test('os atos abrem em ordem e a fama acompanha', () => {
    const done = {};
    assert.equal(nextChapter(done), 'chegada');
    assert.equal(isOpen('placa', done), false);
    for (const [i, act] of ACTS.entries()) {
        assert.equal(rankOf(done), i);
        for (const id of act.ids) {
            assert.equal(isOpen(id, done), true);
            done[id] = true;
        }
    }
    assert.equal(rankOf(done), 4);
    assert.equal(nextChapter(done), null);
});

test('Cobrança passa por duas levas, avisa a polícia de que é defesa e paga uma vez', () => {
    const g = game(), { app, m } = g;
    m.start('cobranca');
    assert.equal(g.gang.length, 3);
    assert.equal(m.action, '');
    reach(g);
    m.act();
    app.options[0][1]();
    assert.equal(m.stage, 1);
    assert.equal(m.truce, true);
    knock(g);
    assert.equal(m.stage, 1);
    assert.equal(g.gang.length, 5);
    knock(g);
    assert.equal(m.stage, 2);
    reach(g);
    m.act();
    app.options[0][1]();
    assert.equal(m.id, null);
    assert.equal(app.driver.cash, 250);
    assert.equal(app.settings.completed.cobranca, true);
});

test('fugir da briga leva à ficha de falha, e tentar de novo volta ao mesmo passo', () => {
    const g = game(), { app, m } = g;
    let again;
    m.card.fail = (mission, reason, retry) => { again = retry; };
    m.start('cobranca', null, 1);
    app.player.x += 200;
    for (let i = 0; i < 50 && m.id; i++) m.update(.1);
    assert.equal(m.id, null);
    again();
    assert.equal(m.id, 'cobranca');
    assert.equal(m.stage, 1);
});

test('o acerto aceita os dois finais e só cobra de quem pode pagar', () => {
    for (const [cash, left] of [[100, 100], [DEBT + 40, 40]]) {
        const g = game(cash), { app, m } = g;
        m.start('acerto');
        reach(g);
        m.act();
        app.options[0][1]();
        assert.equal(app.driver.cash, left);
        assert.equal(!!app.settings.completed.acerto, cash > DEBT);
        if (cash > DEBT) {
            m.start('acerto');
            reach(g);
            m.act();
            assert.equal(app.options.length, 1);
        }
    }
});

test('o homem do envelope desconfia de quem chega perto e some de quem fica longe', () => {
    for (const [gap, why] of [[4, /percebeu/], [45, /sumiu/]]) {
        const { app, m } = game();
        let reason = '';
        m.card.fail = (mission, text) => { reason = text; };
        m.start('cola', null, 1);
        for (let i = 0; i < 200 && m.id; i++) {
            app.player.x = m.target.x - gap;
            app.player.z = m.target.z;
            m.update(.05);
        }
        assert.match(reason, why);
    }
});

test('Na cola exige uma foto dos dois à vista e permite repetir a entrega interrompida', () => {
    const g = game(), { app, m } = g;
    let retry;
    m.card.fail = (mission, reason, again) => { retry = again; };
    m.start('cola', null, 2);
    const { camera } = app;
    camera.position.set(m.target.x - 10, 4, m.target.z);
    camera.lookAt(m.target.x, 4, m.target.z);
    camera.updateMatrixWorld();
    reach(g, 10);
    assert.equal(m.action, 'Fotografar');
    camera.rotateY(Math.PI);
    camera.updateMatrixWorld();
    m.update(.05);
    assert.equal(m.action, '');
    camera.rotateY(-Math.PI);
    camera.updateMatrixWorld();
    app.player.space.solid = () => true;
    m.update(.05);
    assert.equal(m.action, '');
    app.player.space.solid = () => false;
    // O segundo saiu do quadro em retrato, mas ainda cabe em paisagem.
    m.enredo.crew[1].flee.z += 3;
    m.update(.05);
    assert.equal(m.action, '');
    camera.aspect = 16 / 9;
    camera.updateProjectionMatrix();
    m.update(.05);
    assert.equal(m.action, 'Fotografar');
    m.enredo.crew[0].fall = { dead: true };
    m.update(.05);
    assert.equal(m.id, null);
    retry();
    assert.equal(m.stage, 2);
    reach(g, 10);
    m.act();
    assert.equal(m.stage, 3);
    assert.equal(m.truce, true);
});

test('Carro preto só conta o impacto no fugitivo, inclusive quando vira carcaça', () => {
    const { app, m } = game();
    const car = { x: 0, impact: 8, hitSpeed: 8, hitVehicle: {} };
    const runner = { body: { x: -1345, z: -6, v: 10 }, pace: noop, release: noop };
    app.driver.car = car;
    app.world.parts.traffic = { runaway: () => runner };
    m.start('perseguicao');
    Object.assign(app.player, { x: -1348, z: -6 });
    m.update(.05);
    assert.equal(m.enredo.hits, 0);
    car.hitVehicle = runner.body;
    car.hitSpeed = 1.4;
    m.update(.05);
    assert.equal(m.enredo.hits, 0);
    car.hitSpeed = 6;
    m.update(.05);
    m.update(.05);
    assert.equal(m.enredo.hits, 1);
    car.hitVehicle = runner.body = { ...runner.body, loose: {} };
    m.update(1.2);
    m.update(1.2);
    m.update(1.2);
    assert.equal(m.enredo.hits, 3);
    assert.equal(m.stage, 0);
    Object.assign(runner.body, { loose: null, v: 0 });
    m.update(.05);
    assert.equal(m.stage, 1);
});
