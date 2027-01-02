import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const shell = { classList: { add() {}, remove() {} }, append() {} };
globalThis.window ??= globalThis;
globalThis.window.addEventListener ??= () => {};
const { Prisao, cuffTime } = await import('../labs/santos-orla-3d/src/prisao.js');
const { letreiro } = await import('../labs/santos-orla-3d/src/letreiro.js');
letreiro.mount = letreiro.show = letreiro.hide = () => {};

/** Jogo mínimo em volta da prisão: só o que ela lê e chama. */
function game({ level = 1, cash = 100 } = {}) {
    const log = [];
    const player = { x: 0, z: 0, yaw: 0, riding: false, mesh: { rotation: { y: 0 } }, turnLook() {},
        space: { nearest: (x, z) => [x + 2, z] }, reset(x, z) { this.x = x; this.z = z; } };
    const officer = { x: 1, z: 0, ready: true };
    const state = { level, seen: true, hold: 1, reason: 'Agressão', officers: [officer],
        fine: (c, v) => Math.min(c, v ? 10 : 20), report: (...a) => log.push(['report', a[1]]) };
    const app = {
        player, canvas: { closest: () => shell }, settings: { cash }, time: 0,
        driver: { cash, car: null, fare: null }, race: {}, training: {}, boarding: {},
        brawl: { held: null, arrest(o) { this.held = { by: new Set([o]), police: true, cuff: 0 }; }, cuffed() { this.held = null; } },
        input: { clear() {} }, actionKit: { reset() {} }, audio: {}, rig: { zoom: 1, snap() {} },
        missions: { checkpoint: () => null, failed: () => log.push(['failed']) },
        ui: { setHint() {}, toast: (t) => log.push(['toast', t]), els: { toast: {} } },
        cut: (fn) => { log.push(['cut']); fn(); }, cancelTask() {}, syncBikeUi() {}, saveSettings() {},
        goTo(x, z) { log.push(['goTo']); player.x = x; player.z = z; }, caderno: { note() {} }
    };
    const patrol = { state, active: true, units: { reset() {} }, hitOfficer: () => log.push(['hit']),
        clear() { state.level = 0; patrol.active = false; } };
    return { app, patrol, officer, state, log, prison: new Prisao(app, patrol) };
}
const run = (g, seconds, step) => { for (let t = 0; t < seconds; t += step) g.prison.update(step * g.prison.pace); };

test('a algema aperta com mais estrelas e com cada fuga, sem ficar impossível', () => {
    for (let s = 1; s < 5; s++) assert.ok(cuffTime(s + 1) < cuffTime(s));
    assert.ok(cuffTime(3, 2) < cuffTime(3, 1));
    assert.ok(cuffTime(1) > 3.5 && cuffTime(5) > 2);
});

test('o tempo de algema não depende da taxa de quadros', () => {
    for (const step of [1 / 30, 1 / 60, 1 / 144]) {
        const g = game();
        g.prison.catch();
        assert.ok(g.app.brawl.held?.police);
        run(g, cuffTime(1) - 0.1, step);
        assert.equal(g.prison.active, false);
        run(g, 0.2, step);
        assert.equal(g.prison.active, true);
    }
});

test('soltar-se dá folga e sobe a procura, sem prender no mesmo instante', () => {
    const g = game();
    g.prison.catch();
    g.app.brawl.held = null;
    g.prison.escaped(g.officer, 1, 0);
    assert.deepEqual(g.log[g.log.length - 1], ['report', 'Resistência à prisão']);
    assert.equal(g.officer.holding, false);
    g.state.hold = 1;
    g.prison.update(0.1);
    assert.equal(g.state.hold, 0);
    run(g, 3, 1 / 30);
    g.state.hold = 1;
    g.prison.update(0.1);
    assert.equal(g.state.hold, 1);
});

test('detido termina sempre solto, uma vez só, com a câmera e o agente de volta ao normal', () => {
    const g = game({ cash: 0 });
    g.state.fine = () => 0;
    g.prison.catch();
    g.prison.bust(false);
    g.prison.bust(false);
    assert.ok(g.prison.active);
    run(g, 12, 1 / 30);
    assert.equal(g.prison.active, false);
    assert.equal(g.prison.pace, 1);
    assert.equal(g.officer.holding, false);
    assert.equal(g.app.rig.zoom, 1);
    assert.equal(g.log.filter((l) => l[0] === 'goTo').length, 1);
    assert.match(g.log.at(-1)[1], /Solto perto do Posto/);
});

test('agente longe ou caído não agarra, e em prova ou treino a cena vai direto', () => {
    const g = game();
    g.officer.x = 9;
    g.prison.catch();
    assert.equal(g.app.brawl.held, null);
    assert.equal(g.prison.active, false);
    g.app.race.active = true;
    g.prison.catch();
    assert.equal(g.prison.active, true);
});
