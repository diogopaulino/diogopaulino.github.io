import { test } from 'node:test';
import assert from 'node:assert/strict';
import './santos-three.mjs';
const { snapshot, validSave, Partidas } = await import('../labs/santos-orla-3d/src/partidas.js');

const list = ['mare', 'taxi', 'pedal', 'foto', 'resgate', 'fita', 'placa', 'expresso', 'baia', 'retreta'].map(id => ({ id }));
const scene = () => ({
    missions: { id: 'mare', stage: 3, mare: { take: true }, list },
    player: { x: -1030, z: 84, look: 1.4, riding: false, skate: { on: false } },
    world: { dayIndex: 1 }, race: {}, rig: { pitch: .2, phase: 'walk' },
    driver: { cash: 60, traffic: { saveVehicle: () => null } },
    settings: { completed: { fita: true } }, visited: new Set(['concha']),
    robbery: { used: new Set(['via-3']) }, caderno: { shown: new Set(['jardins']) },
    actionKit: { rounds: 7 }, brawl: { hp: 64 },
    patrol: { state: { level: 2, reason: 'Assalto na praia', x: -1030, z: 86, dir: 1, duration: 3, radio: 1, run: 0, search: 0 } }
});

test('a partida leva a escolha da barraca, a busca e o progresso sem duplicar o ator', () => {
    const d = JSON.parse(JSON.stringify(snapshot(scene())));
    assert.ok(validSave(d, list));
    assert.deepEqual(d.task, { id: 'mare', stage: 3, take: true });
    assert.equal(d.pursuit.reason, 'Assalto na praia');
    assert.equal(d.rounds, 7);
    assert.equal(d.hp, 64);
    assert.equal(d.skating, false);
    assert.equal(d.state.cash, 60);
    assert.deepEqual(d.used, ['via-3']);
    assert.deepEqual(d.visited, ['concha']);
});

test('a Retreta volta ao capítulo salvo, com o tempo da entrega', () => {
    const app = scene();
    Object.assign(app.missions, { id: 'retreta', stage: 6, elapsed: 72 });
    app.settings.retreta = { stage: 6, cofre: true };
    const d = JSON.parse(JSON.stringify(snapshot(app)));
    assert.ok(validSave(d, list));
    assert.deepEqual(d.task, { id: 'retreta', stage: 6, elapsed: 72 });
    assert.deepEqual(d.state.retreta, { stage: 6, cofre: true });
    for (const bad of [{ stage: 8 }, { stage: -1 }, { elapsed: null }]) assert.ok(!validSave({ ...d, task: { ...d.task, ...bad } }, list));
});

test('continuação preserva passageiro e bônus perdido e recusa uma corrida sem carro', () => {
    const app = scene();
    app.missions.id = null;
    app.driver.car = { passenger: true };
    app.driver.traffic.saveVehicle = () => ({ kind: 1, dir: 1, x: 5, z: -6, tint: 0x7777ff, police: false, plateId: 27, frontDent: 0, rearDent: .7 });
    app.driver.fare = { pickup: { x: 3, z: -8 }, drop: { x: 450, z: -8 }, bonus: 0 };
    // Em cena, o passageiro aponta para a própria parada: a partida precisa caber em JSON mesmo assim.
    const { pickup } = app.driver.fare;
    pickup.body = { stop: pickup };
    const d = snapshot(app);
    assert.equal(d.task.id, 'taxi');
    assert.equal(JSON.parse(JSON.stringify(d)).task.pickup.x, 3);
    assert.ok(d.task.passenger);
    assert.equal(d.task.bonus, 0);
    assert.ok(validSave(d, list));
    for (const patch of [{ kind: 3, police: true }, { frontDent: -1 }, { rearDent: 1.1 },
        { tint: 0xffffff + 1 }, { plateId: NaN }, { dir: 0 }]) {
        assert.equal(validSave({ ...d, car: { ...d.car, ...patch } }, list), false);
    }
    d.car = null;
    assert.ok(!validSave(d, list));
});

test('uma gravação automática nova não altera as partidas manuais', () => {
    const app = scene();
    const saves = Object.assign(Object.create(Partidas.prototype), { app });
    const store = new Map();
    globalThis.localStorage = { setItem: (k, v) => store.set(k, v), getItem: k => store.get(k) };
    assert.ok(saves.write(1));
    app.driver.cash = 91;
    assert.ok(saves.write(0));
    assert.equal(saves.read(0).state.cash, 91);
    assert.equal(saves.read(1).state.cash, 60);
    assert.equal(saves.read(2), null);
    app.driver.cash = -5;
    assert.equal(saves.write(1), false);
    assert.equal(saves.read(1).state.cash, 60);
    globalThis.localStorage.setItem = () => { throw Error('sem espaço'); };
    assert.equal(saves.write(1), false);
    delete globalThis.localStorage;
});

test('ignora formatos antigos, coordenadas inválidas e etapas fora da lista', () => {
    const d = snapshot(scene());
    for (const patch of [{ x: Infinity }, { version: 0 }, { task: { id: 'expresso', stage: 4 } },
        { task: { id: 'pedal', next: 5 } }, { state: { cash: -1 } }, { task: { id: 'inexistente' } }]) {
        assert.equal(validSave({ ...d, ...patch }, list), false);
    }
});

test('retoma uma exposição incompleta e ignora anexos inválidos', () => {
    const app = scene();
    const photos = { index: 2, jpg: 'data:image/jpeg;base64,/9j/' };
    Object.assign(app.missions, { id: 'foto', stage: 0, foto: { archive: () => photos } });
    const d = snapshot(app);
    assert.ok(validSave(d, list));
    assert.deepEqual(d.task.photos, photos);
    for (const patch of [{ index: 3 }, { jpg: 4 }, { jpg: 'https://example.com/foto.jpg' }]) {
        d.task.photos = { ...photos, ...patch };
        assert.equal(validSave(d, list), false);
    }
});

test('salva posição, rumo, passageiros e penalidade do bote e recusa combinações impossíveis', async () => {
    const { BASE } = await import('../labs/santos-orla-3d/src/navegacao.js');
    const app = scene();
    app.patrol.state.level = 0;
    Object.assign(app.player, { x: BASE.x, z: BASE.z });
    Object.assign(app.missions, { id: 'baia', stage: 2, baia: {
        count: 2, elapsed: 61.5, delay: 5, craft: { yaw: -1.72 }
    } });
    const d = JSON.parse(JSON.stringify(snapshot(app)));
    assert.deepEqual(d.task, { id: 'baia', stage: 2, count: 2, elapsed: 61.5, delay: 5, heading: -1.72 });
    assert.equal(validSave(d, list), true);
    for (const patch of [{ count: 0 }, { heading: NaN }, { delay: -1 }, { elapsed: Infinity },
        { stage: 0 }, { stage: 1 }, { stage: 3 }, { stage: 4 }, { photos: { jpg: 'foto' } }]) {
        assert.equal(validSave({ ...d, task: { ...d.task, ...patch } }, list), false);
    }
    for (const patch of [{ x: 0 }, { z: 0 }, { riding: true }, { pursuit: scene().patrol.state }]) {
        assert.equal(validSave({ ...d, ...patch }, list), false);
    }
    app.missions.tape = { el: { open: true } };
    assert.equal(snapshot(app).task.radio, true);
    app.missions.tape.el.open = false;
    assert.equal(snapshot(app).task.radio, undefined);
    app.missions.stage = 3;
    app.missions.baia.count = 0;
    app.pinned = { x: BASE.x, z: BASE.z + 15, name: 'Baía de Santos' };
    const free = snapshot(app);
    assert.ok(validSave(free, list));
    free.target.x = 0;
    assert.equal(validSave(free, list), false);
});
