import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Assalto } = await import('../labs/santos-orla-3d/src/assalto.js');
const { Ocorrencia } = await import('../labs/santos-orla-3d/src/ocorrencia.js');
const { Reacoes } = await import('../labs/santos-orla-3d/src/queda.js');
const { createHuman } = await import('../labs/shared/gfx/human.js');

function setup(witness = true) {
    const life = new Reacoes();
    const player = { x: 0, z: 0, y: 0, look: 0, space: { solid: () => false } };
    const npc = { h: createHuman(), pedestrian: 'via-9', caution: 0.6, lane: {} };
    npc.h.object.position.set(0, 0, 2);
    const other = { h: createHuman() };
    other.h.object.position.set(-3, 0, 1);
    life.begin(0, player, player.space);
    life.register(npc);
    if (witness) life.register(other);
    life.hasTarget = p => p.targetFrame === life.frame;
    const app = {
        mode: 'tourist', actionKit: { armed: true, available: true }, driver: { cash: 8 },
        missions: {}, race: {}, player, patrol: { state: new Ocorrencia() }, world: { sky: { night: 0 }, parts: { life } },
        settings: {}, saveSettings() {}, ui: { toast() {} }
    };
    const robbery = new Assalto(app);
    return { robbery, app, npc, other, life };
}

test('assalto exige modo livre e um pedestre adulto visível no arco à frente', () => {
    const { robbery, app, npc } = setup();
    for (const [o, key, val] of [[app, 'mode', 'map'], [app.actionKit, 'armed', false],
        [app.actionKit, 'available', false], [app.missions, 'id', 'mare'], [app.driver, 'fare', {}],
        [npc, 'child', true], [npc, 'pedestrian', null], [app.player, 'look', Math.PI], [app.player.space, 'solid', () => true]]) {
        const old = o[key];
        o[key] = val;
        assert.equal(robbery.action, '', key);
        assert.equal(robbery.act(), false, key);
        o[key] = old;
    }
    assert.equal(robbery.action, 'Assaltar');
    npc.h.object.position.z = 6;
    assert.equal(robbery.act(), false, 'revalida o alcance no toque');
});

test('testemunha se assusta, a vítima entrega uma só vez e a abordagem aciona a patrulha', () => {
    const { robbery, app, other, npc, life } = setup();
    assert.ok(robbery.act());
    assert.ok(robbery.act());
    assert.ok(other.alarm);
    assert.equal(app.patrol.state.level, 3);
    assert.equal(app.patrol.state.source, 'Testemunha');
    robbery.update(0.5);
    life.pose(npc);
    assert.ok(npc.h.bones.armL.rotation.x < -0.5);
    assert.equal(app.driver.cash, 8);
    robbery.update(1.4);
    assert.ok(app.driver.cash > 8);
    assert.equal(app.settings.ledger[0].amount, app.driver.cash - 8);
    robbery.update(8);
    robbery.reset();
    assert.equal(robbery.act(), false);
    assert.equal(app.settings.ledger.length, 1);
    assert.equal(app.patrol.state.reports, 1);
    npc.pedestrian = 'via-10';
    assert.ok(robbery.act(), 'outra pessoa no mesmo objeto do lote');
});

test('a vítima pode fugir e um encontro interrompido não dá crédito nem apaga a ocorrência', () => {
    for (const why of ['fuga', 'guardar', 'disparo', 'afastar', 'queda', 'sair', 'reciclar']) {
        const { robbery, app, npc, life } = setup(false);
        if (why === 'fuga') npc.caution = 0.1;
        assert.ok(robbery.act());
        assert.equal(app.patrol.state.level, 2);
        if (why === 'guardar') app.actionKit.armed = false;
        if (why === 'disparo') app.actionKit.recoil = 0.18;
        if (why === 'afastar') app.player.x = 8;
        if (why === 'queda') npc.fall = {};
        if (why === 'sair') robbery.reset();
        if (why === 'reciclar') life.begin(0, app.player, app.player.space);
        robbery.update(2);
        assert.equal(app.driver.cash, 8, why);
        assert.equal(app.patrol.state.reports, 1);
    }
});
