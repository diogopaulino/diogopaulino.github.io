import './santos-three.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const image = (a, b, c, d) => ({ data: new Uint8ClampedArray((c ?? a) * (d ?? b) * 4) });
const context = () => new Proxy({}, {
    get: (t, k) => k in t ? t[k] : k === 'getImageData' || k === 'createImageData' ? image
        : k === 'measureText' ? () => ({ width: 10 }) : () => ({ addColorStop() {} }),
    set: (t, k, v) => (t[k] = v, true)
});
globalThis.matchMedia = () => ({ matches: false });
globalThis.document = { createElement: () => ({ width: 1, height: 1, getContext: context, style: {} }) };

const base = '../labs/santos-orla-3d/src/';
const { createTraffic } = await import(base + 'traffic.js');
const { unwarpZ, warpZ } = await import(base + 'config.js');
const { Ocorrencia } = await import(base + 'ocorrencia.js');
const { TRAVESSAS } = await import(base + 'travessas.js');

function scene(x, z, driving) {
    const traffic = createTraffic({ id: 'high', cars: 40, parked: 52, people: 0 });
    const state = new Ocorrencia();
    const player = { x, z, cz: unwarpZ(x, z), people: [], blockers: [], vx: 0, vz: 0, speed: 0 };
    const world = { focus: { x }, player };
    let now = 0;
    const tick = () => {
        now += 1 / 60;
        if (traffic.vehicle) traffic.drive(1 / 60, {});
        traffic.update(now, 1 / 60, world);
    };
    for (let i = 0; i < 240; i++) tick();
    if (driving) {
        let slot;
        traffic.forEachParked((p) => { if (!slot && p.slot != null && p.kind < 3) slot = p; });
        player.vehicle = Object.assign(traffic.enterCar(slot), { x, z, yaw: Math.PI / 2 });
    }
    const hunters = () => traffic.wrecks.filter((w) => w.active && w.hunt);
    return { traffic, state, player, hunters, tick };
}

function chase(s, seconds) {
    s.state.report(s.player, 'teste', 3, 'Patrulha');
    s.state.patrols = s.traffic.patrols;
    let near = Infinity;
    for (let i = 0; i < seconds * 60; i++) {
        s.state.search = 0;
        const result = s.state.update(1 / 60, s.player);
        s.traffic.setPursuit(s.state);
        s.tick();
        for (const w of s.hunters()) {
            assert.ok(Number.isFinite(w.x + w.z + w.yaw + w.v));
            near = Math.min(near, Math.hypot(w.x - s.player.x, w.z - s.player.z));
        }
        if (result === 'caught') return { near, caught: true };
    }
    return { near, caught: false };
}

test('a patrulha desce para a areia e faz a abordagem', () => {
    const s = scene(120, warpZ(120, 75), true);
    const r = chase(s, 28);
    assert.ok(r.caught && r.near < 9);
});

test('a patrulha entra na transversal atrás do carro', () => {
    const street = TRAVESSAS[8];
    const p = street.points.find((q) => q.d > 60) ?? street.points.at(-1);
    const r = chase(scene(p.x, p.z, true), 28);
    assert.ok(r.caught && r.near < 9);
});

test('encerrada a busca, a viatura larga a perseguição', () => {
    const s = scene(200, warpZ(200, -24), true);
    chase(s, 12);
    assert.ok(s.hunters().length > 0);
    s.state.clear();
    s.traffic.setPursuit(s.state);
    for (let i = 0; i < 240; i++) s.tick();
    assert.equal(s.hunters().length, 0);
});

test('o carro fica onde o jogador desceu e pode ser retomado', () => {
    const s = scene(40, warpZ(40, 80), true);
    s.tick();
    const { x, z, plateId } = s.traffic.vehicle;
    const out = s.traffic.exitCar();
    assert.ok(out && Math.hypot(out.car.x - x, out.car.z - z) < 0.3 && !s.traffic.vehicle);
    for (let i = 0; i < 120; i++) s.tick();
    const again = s.traffic.nearbyCar(out.x, out.z);
    assert.equal(again.plateId, plateId);
    assert.ok(s.traffic.enterCar(again));
});

test('vidros do carro sobrevivem ao salvamento e o conserto apaga as marcas da vaga', () => {
    const { traffic } = scene(40, warpZ(40, 80), true);
    Object.assign(traffic.vehicle, { panes: 5, holes: 0xf395716e, holeOffsets: 0xc10a6231 });
    const saved = JSON.parse(JSON.stringify(traffic.saveVehicle()));
    traffic.leaveCar();
    assert.equal(traffic.restoreVehicle({ ...saved, panes: 64 }), null);
    assert.equal(traffic.restoreVehicle({ ...saved, holes: -1 }), null);
    assert.equal(traffic.restoreVehicle({ ...saved, holes: 0x100000000 }), null);
    assert.equal(traffic.restoreVehicle({ ...saved, holeOffsets: -1 }), null);
    const car = traffic.restoreVehicle(saved);
    assert.equal(car.panes, 5);
    assert.equal(car.holes, 0xf395716e);
    assert.equal(car.holeOffsets, 0xc10a6231);
    Object.assign(car, { panes: 0, holes: 0, holeOffsets: 0 });
    traffic.leaveCar();
    let parked;
    traffic.forEachParked(p => { if (p.plateId === car.plateId) parked = p; });
    assert.ok(parked);
    assert.equal(parked.panes, 0);
});

test('o raio alcança a janela dianteira do motorista do ônibus e passa acima do capô do sedã', async () => {
    const { Ray, Vector3 } = await import('three');
    const { traffic } = scene(40, warpZ(40, 80), false);
    const ray = new Ray(new Vector3(5, 2.05, 5.05), new Vector3(-1, 0, 0));
    const bus = { kind: 3 };
    assert.equal(traffic.surface(bus, ray, 3), null);
    const glass = traffic.surface(bus, ray, 8);
    assert.equal(glass.pane, 4 << 7);
    assert.ok(glass.distance > 3.7 && glass.distance < 3.9);
    ray.origin.set(5, 1.25, 1.65);
    assert.equal(traffic.surface({ kind: 1 }, ray, 8), null);
    ray.origin.y = .65;
    assert.equal(traffic.surface({ kind: 1 }, ray, 8).pane, 0);
});

test('durante um quadro longo a moto solta detecta o contato antes de passar pela pessoa', () => {
    const { traffic, player } = scene(40, warpZ(40, 80), false);
    const { x, z } = player;
    const moto = traffic.adopt({ kind: 11, x, z, yaw: 0, tint: traffic.cars[0].tint });
    moto.loose = { vx: 36, vz: 0, w: 0, age: 0 };
    let hits = 0;
    const actor = { h: { object: { position: { x: x + 1, z } } } };
    traffic.setCrowd({
        forEachTarget(visit) { visit(actor, 'person'); },
        hit() { hits++; return true; }
    });
    traffic.update(5, .05, { player, focus: { x } });
    assert.ok(moto.x > x + 1.7);
    assert.equal(hits, 1);
});
