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
    Object.assign(traffic.vehicle, { panes: 5, holes: 0xf395716e, holeOffsets: 0xc10a6231, punctures: [.79,.37,.89,2], faults: 1 });
    const saved = JSON.parse(JSON.stringify(traffic.saveVehicle()));
    traffic.leaveCar();
    assert.equal(traffic.restoreVehicle({ ...saved, panes: 64 }), null);
    assert.equal(traffic.restoreVehicle({ ...saved, holes: -1 }), null);
    assert.equal(traffic.restoreVehicle({ ...saved, holes: 0x100000000 }), null);
    assert.equal(traffic.restoreVehicle({ ...saved, holeOffsets: -1 }), null);
    assert.equal(traffic.restoreVehicle({ ...saved, punctures: [1,2,3] }), null);
    assert.equal(traffic.restoreVehicle({ ...saved, faults: 256 }), null);
    const car = traffic.restoreVehicle(saved);
    assert.deepEqual(car.punctures, [.79,.37,.89,2]);
    assert.equal(car.faults, 1);
    assert.equal(car.panes, 5);
    assert.equal(car.holes, 0xf395716e);
    assert.equal(car.holeOffsets, 0xc10a6231);
    Object.assign(car, { panes: 0, holes: 0, holeOffsets: 0, punctures: null, faults: 0 });
    traffic.leaveCar();
    let parked;
    traffic.forEachParked(p => { if (p.plateId === car.plateId) parked = p; });
    assert.ok(parked);
    assert.equal(parked.panes, 0);
    assert.equal(parked.punctures, null);
    assert.equal(parked.faults, 0);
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
    // No recorte do para-lama a primeira superfície é a própria banda.
    const sedan = { kind: 1, yaw: 0, x: 0, y: 0, z: 0 };
    ray.origin.set(5, .594, 1.41);
    const wheel = traffic.surface(sedan, ray, 8);
    assert.equal(wheel.material, 2);
    const hit = () => traffic.hit(sedan, -1, 0, ray.origin, ray.direction, wheel);
    assert.equal(hit().deflated, true);
    assert.equal(sedan.faults, 1);
    assert.equal(hit().deflated, false);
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

test('disparo pela porta tira o motorista ferido do controle mesmo com segundo raio curto', async () => {
    const { Ray, Vector3 } = await import('three');
    const { traffic, tick } = scene(40, warpZ(40, 80), false);
    const c = traffic.cars.find(o => !o.police && o.kind < 3);
    Object.assign(c, { kind: 1, x: 40, z: warpZ(40, 80), yaw: 0, v: 8, crew: .4, off: false });
    const ray = new Ray(new Vector3(5, 1.18, -1.82), new Vector3(-1, 0, .436).normalize());
    const pillar = traffic.surface(c, ray, 9);
    assert.ok(Math.abs(pillar.at[2] - .02) < .045);
    assert.equal(pillar.contact, null, 'a coluna não cede como a chapa da porta');
    ray.origin.set(5, .76, .17);
    ray.direction.set(-1, 0, 0);
    const first = traffic.surface(c, ray, 9);
    assert.equal(first.material, 1);
    const fromMuzzle = traffic.surface(c, ray, first.distance + .12);
    assert.equal(fromMuzzle.contact?.victim, 0);
    const hit = traffic.hit(c, -1, 0, { x: 45, y: 3.22, z: c.z + .17 }, ray.direction, fromMuzzle);
    assert.equal(hit.hurt, 'hurt');
    assert.equal(hit.victim, 0);
    assert.equal(traffic.cars.includes(c), false);
    const w = traffic.wrecks.find(o => o.active && o.plateId === c.plateId);
    assert.equal(w.wound, 1);
    assert.equal(w.punctures.length, 4);
    assert.equal(w.loose.vz, 8);
    assert.ok(w.loose.coast && w.loose.w < 0);
    for (let i = 0; i < 40; i++) tick();
    assert.ok(w.z > c.z);
    assert.equal(w.loose?.coast, false);
});

test('a janela quebrada do ônibus dá passagem ao tiro que alcança o motorista', async () => {
    const { Ray, Vector3 } = await import('three');
    const { traffic } = scene(40, warpZ(40, 80), false);
    const c = { kind: 3, crew: .77, yaw: 0 };
    const ray = new Ray(new Vector3(4,2.03,4.91), new Vector3(-1,0,0));
    const closed = traffic.surface(c, ray, 8);
    assert.equal(closed.contact?.victim, 0);
    c.panes = closed.pane;
    const open = traffic.surface(c, ray, 8);
    assert.ok(open.open && open.distance > closed.distance);
    assert.equal(open.contact?.victim, 0);
    c.dead = 1;
    assert.ok(!traffic.surface(c, ray, 8)?.contact);
});

// O canvas sem DOM deste teste devolve todos os canais zerados. Para os
// raios que cruzam as janelas, simular o canal verde da máscara de vidro.
async function glassMask(t) {
    const { carMaterial } = await import(base + 'cars.js');
    const image = carMaterial().map.image, data = image.data;
    image.data = new Proxy(data, { get: (pixels, index) => index % 4 === 1 ? 255 : pixels[index] });
    t.after(() => { image.data = data; });
}

test('a mira sobre o ombro alcança o motorista no primeiro disparo lateral, sem parar a mira na janela', async t => {
    const { Acao, Impact } = await import(base + 'acao.js');
    const { Vector3 } = await import('three');
    const { traffic, player } = scene(40, warpZ(40, 80), false);
    await glassMask(t);
    const c = traffic.cars.find(o => !o.police && o.kind < 3);
    const y = 2.46, z = player.z;
    Object.assign(c, { kind: 1, x: 40, y, z, yaw: 0, v: 4, crew: .432, off: false });
    Object.assign(player, { x: c.x + 1.5, y, z: z + .786 });
    const world = { blockers: () => [], parts: {
        life: { forEachTarget() {} },
        traffic: { cars: [c], surface: traffic.surface, forEachParked() {} }
    } };
    const app = { player, world, patrol: { state: { officers: [] } } };
    const cast = new Impact(app), kit = Object.assign(Object.create(Acao.prototype), { app, cast, tmp: new Vector3() });
    const eye = new Vector3(player.x + 1.85, y + 1.73, player.z - .58);
    const direction = new Vector3(c.x + .355, y + 1.15, z + .206).sub(eye).normalize();
    const sight = cast.trace(eye, direction, 18);
    assert.equal(sight.surface.contact.victim, 0);
    const { start, reach } = kit.trajectory(eye, direction, sight);
    const old = sight.point.clone().sub(start).normalize();
    assert.equal(cast.trace(start, old, 6).surface.contact, null, 'a reta até o vidro desviava da pessoa');
    const hit = cast.trace(start, direction, reach + .12);
    const result = traffic.hit(c, direction.x, direction.z, hit.point, direction, hit.surface);
    assert.equal(result.pane, 4);
    assert.equal(result.victim, 0);
    assert.ok(result.interior && result.hurt);
    assert.ok(traffic.wrecks.find(w => w.active && w.plateId === c.plateId).loose.coast);
});

test('ao volante, o teto bloqueia, o vidro cede uma vez e o tiro alcança o motorista ao lado', async t => {
    const { Vector3 } = await import('three');
    const { traffic } = scene(40, warpZ(40, 80), true);
    const own = Object.assign(traffic.vehicle, { kind: 1, yaw: 0, y: 2.46, v: 6 });
    const start = traffic.gunOrigin(own, new Vector3());
    assert.ok(Math.abs(start.x - own.x - .355) < .001);
    const up = new Vector3(0, 1, 0);
    const roof = traffic.shotExit(own, up);
    assert.equal(roof.pane, 0);
    assert.equal(roof.material, 1);
    assert.equal(traffic.hit(own, 0, 0, start, up, roof).victim, -1);
    assert.equal(own.punctures.length, 4);
    await glassMask(t);
    const dir = new Vector3(-1, 0, 0);
    const exit = traffic.shotExit(own, dir);
    assert.equal(exit.pane, 16);
    assert.equal(own.panes, 0, 'a assistência de mira não quebra vidro');
    const result = traffic.hit(own, -1, 0, start, dir, exit);
    assert.equal(result.victim, -1);
    assert.equal(result.glass, 'estoura');
    assert.equal(own.panes, 16);
    assert.equal(traffic.shotExit(own, dir), null);
    assert.equal(own.v, 6);
    assert.ok(!own.dead && !own.wound);
    const target = traffic.cars.find(o => !o.police && o.kind < 3);
    Object.assign(target, { kind: 1, yaw: 0, y: own.y, x: own.x - 3.1, z: start.z - .206, v: 6, crew: .432, off: false });
    const next = traffic.hit(target, -1, 0, start, dir);
    assert.equal(next.victim, 0);
    assert.equal(next.pane, 4);
    assert.ok(traffic.wrecks.find(w => w.active && w.plateId === target.plateId).loose.coast);
});

test('o vão acima da moto fica livre e o piloto atingido se separa dela uma vez', async () => {
    const { Ray, Vector3 } = await import('three');
    const { traffic } = scene(40, warpZ(40, 80), false);
    const c = traffic.cars.find(o => !o.police && o.kind !== 3);
    Object.assign(c, { kind: 8, yaw: 0, v: 6, crew: .4, off: false });
    const ray = new Ray(new Vector3(4,1.24,.8), new Vector3(-1,0,0));
    assert.equal(traffic.surface(c, ray, 8), null);
    ray.origin.z = -.09;
    const surface = traffic.surface(c, ray, 8);
    assert.equal(surface.contact?.victim, 0);
    const ejected = [];
    traffic.setCrowd({ eject: (...args) => ejected.push(args) });
    const hit = traffic.hit(c, -1, 0, { x: c.x + 4, y: 3.7, z: c.z - .09 }, ray.direction, surface);
    assert.equal(hit.victim, 0);
    const w = traffic.wrecks.find(o => o.active && o.plateId === c.plateId);
    assert.ok(w.lying && !w.crew && !w.loose.coast);
    assert.equal(traffic.surface(w, ray, 8), null);
    assert.equal(ejected.length, 1);
    assert.equal(ejected[0][6], 6);
    assert.equal(ejected[0][7], 'rider');
});

test('passageiro do táxi intercepta o tiro da patrulha, interrompe a corrida e só desce na parada', async () => {
    const { Luta } = await import(base + 'luta.js');
    const { traffic } = scene(40, warpZ(40, 80), true);
    const c = Object.assign(traffic.vehicle, { kind: 1, yaw: 0, passenger: true, v: 7 });
    const ejected = [];
    traffic.setCrowd({ eject: (...args) => ejected.push(args) });
    let cancelled = 0;
    const app = {
        world: { parts: { traffic } }, audio: { clank() {} }, ui: { toast() {} },
        driver: { cancelFare() { cancelled++; c.passenger = false; } }
    };
    const fight = Object.assign(Object.create(Luta.prototype), { app });
    fight.struckCar(c, { x: c.x - 4, y: (c.y ?? 2.46) + .76, z: c.z + .17 }, { x: 1, y: 0, z: 0 }, true, 1, 0);
    assert.equal(cancelled, 1);
    assert.equal(c.wound, 2);
    traffic.drive(.01, {});
    assert.equal(ejected.length, 0);
    c.v = 0;
    traffic.drive(.01, {});
    assert.equal(ejected.length, 1);
    assert.equal(c.wound, 0);
});
