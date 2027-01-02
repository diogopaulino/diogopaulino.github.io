import './santos-three.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const S = '../labs/santos-orla-3d/src/';
const { Scene } = await import('three');
const { Pescaria, PESCA } = await import(S + 'pescaria.js');
const { fishingMotion } = await import(S + 'pesca.js');
const { TRAILS, progress, redeem, trailStop } = await import(S + 'passaporte.js');
const { transact } = await import(S + 'caderno.js');
const { spotById } = await import(S + 'catalogo.js');
const { Player } = await import(S + 'player.js');

function game() {
    const scene = new Scene(), player = new Player(scene, { x: PESCA.x, z: PESCA.z, yaw: 0 });
    let alerts = 0;
    const app = {
        scene, player, settings: {}, world: { climate: { rain: .3 }, ocean: { surfaceAt: () => .21 }, parts: {} },
        time: 25, audio: { chime() { alerts++; } }, goTo(x, z, yaw) { player.reset(x, z, yaw); }
    };
    const m = { app, stage: 0, panel: { dataset: {} }, display() {}, finish(reward) { this.reward = reward; this.pesca.stop(); } };
    const f = m.pesca = new Pescaria(m);
    f.start();
    const step = (dt) => { player.sync(dt); f.update(dt); };
    const launch = () => {
        assert.equal(f.action, 'Lançar');
        f.act();
        step(2.43);
        assert.equal(f.action, 'Recolher');
        step(f.delay + .01);
        assert.equal(f.action, 'Fisgar');
        assert.equal(m.panel.dataset.bite, 'yes');
    };
    return { app, m, f, step, launch, bells: () => alerts };
}

test('pesque e solte usa a posição das mãos, lança uma vez e premia após a terceira soltura', () => {
    const { app, m, f, step, launch, bells } = game();
    for (let i=0;i<3;i++) {
        launch();
        assert.equal(m.stage,i);
        f.act();
        f.act();
        step(4.9);
        const mesh = f.gear.root.getObjectByName('tainhas');
        assert.equal(mesh.count,1);
        assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
        assert.equal(m.reward,undefined);
        step(2.3);
    }
    assert.equal(bells(),3);
    assert.equal(m.reward,120);
    assert.equal(app.settings.fishingBest,120);
    assert.equal(f.gear.root.visible,false);
    const old = f.gear;
    f.start();
    assert.equal(f.gear,old);
    assert.equal(f.misses,0);
});
test('perder a janela, puxar cedo e sair da grade custam o bônus, preservando o recorde e a etapa', () => {
    const { app, m, f, step, launch } = game();
    app.settings.fishingBest = 105;
    m.stage = 2;
    launch();
    step(1.46);
    assert.equal(f.state,'miss');
    step(1.8);
    f.act();
    step(2.45);
    f.act();
    assert.equal(f.reason,'Cedo demais');
    step(1.8);
    launch();
    app.player.x += 6;
    step(.1);
    assert.equal(f.target,PESCA);
    assert.equal(f.action,'');
    assert.equal(f.gear.root.visible,false);
    step(1);
    assert.equal(f.misses,3);
    app.player.x = PESCA.x;
    launch();
    f.act();
    step(7.2);
    assert.equal(m.reward,75);
    assert.equal(app.settings.fishingBest,105);
});
test('a fase manual da vara não muda a captura de um pescador vizinho', () => {
    const before = fishingMotion(2,18);
    const pull = fishingMotion(2,18,0,{}, { phase:8, caught:true });
    assert.equal(pull.lift,1);
    assert.deepEqual(fishingMotion(2,18),before);
});
test('os quinze carimbos existem no guia e cada roteiro só paga uma vez, mesmo zerando o guia', () => {
    const app = { settings: {}, driver: { cash: 100 }, visited: new Set(), saveSettings() { assert.equal(this.settings.cash,this.driver.cash); } };
    for (const trail of TRAILS) {
        assert.equal(redeem(app,trail,transact),false);
        for (const id of trail.ids) {
            const next = progress(app,trail).next;
            assert.equal(next.id,id);
            assert.equal(trailStop(app,trail.key).id,id);
            assert.ok(Number.isFinite(spotById(id).z));
            app.visited.add(id);
        }
        assert.equal(progress(app,trail).next,null);
        assert.equal(trailStop(app,trail.key),null);
        assert.equal(redeem(app,trail,()=>false),false);
        assert.equal(redeem(app,trail,transact),true);
        assert.equal(progress(app,trail).paid,true);
        assert.equal(redeem(app,trail,transact),false);
    }
    assert.equal(app.visited.size,15);
    assert.equal(app.driver.cash,340);
    assert.equal(app.settings.ledger.length,3);
    app.visited = new Set(TRAILS[0].ids);
    assert.equal(redeem(app,TRAILS[0],transact),false);
});
