import './santos-three.mjs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const base = '../labs/santos-orla-3d/src/';
const { driver } = await import(base + 'direcao.js');
const { besideCar, driveFree, overlap, release, slide, surfaceAt, terrainStops } = await import(base + 'livre.js');
const { ZONES, DECK_BAR, seaDepth, warpZ } = await import(base + 'config.js');

const car = (o = {}) => {
    const c = Object.assign(driver(0, 1, 4.5, 1.78), { kind: 1, yaw: Math.PI / 2, z: warpZ(0, -7) }, o);
    return release(c);
};
function run(c, seconds, input, obstacles = [], space = null) {
    let impact = 0;
    for (let i = 0; i < seconds * 60; i++) {
        driveFree(c, 1 / 60, input, obstacles, space);
        impact = Math.max(impact, c.impact);
    }
    return impact;
}

test('acelera, freia e vira para qualquer lado, sem ficar presa à faixa', () => {
    const c = car();
    run(c, 5, { forward: 1 });
    assert.ok(c.v > 14 && c.v < 28);
    run(c, 4, { forward: -1 });
    assert.ok(c.v < 0 && c.v >= -8);
    const t = car();
    run(t, 2, { forward: 0.6 });
    run(t, 2, { forward: 0.3, strafe: 1 });
    assert.ok(t.yaw < 0.8 && t.cz > ZONES.roadS[1]);
});

test('anda na areia com menos aderência e para antes do mar fundo', () => {
    const c = car({ z: warpZ(0, 80) });
    run(c, 10, { forward: 1 });
    assert.equal(c.surface.id, 'areia');
    assert.ok(c.v > 8);
    assert.ok(surfaceAt(0, 80).mu < surfaceAt(0, -7).mu);
    const sea = car({ z: warpZ(0, 170), yaw: 0 });
    run(sea, 14, { forward: 1 });
    assert.ok(seaDepth(sea.cz, sea.x) <= 0.5);
});

test('parede e poste seguram o carro; de quina, ele gira', () => {
    const wall = { solid: (x, z, r) => x + r > 20 };
    const c = car({ v: 16 });
    const impact = run(c, 2, {}, [], wall);
    assert.ok(impact > 10 && c.frontDent > 0);
    assert.ok(c.x + c.len / 2 < 20.1);
    const z0 = warpZ(0, -7) + 0.7;
    const post = { solid: (x, z, r) => Math.hypot(x - 18, z - z0) < r + 0.15 };
    const p = car({ v: 14 });
    run(p, 2, {}, [], post);
    assert.ok(Math.abs(p.yaw - Math.PI / 2) > 0.05);
    assert.ok(p.v < 7);
});

test('móvel leve quebra na batida e também cede quando o carro empurra devagar', () => {
    const make = () => {
        const s = { broken: false, solid: (x, z, r) => !s.broken && Math.hypot(x - 6, z - warpZ(0, -7)) < r + 0.1 };
        s.breakAt = (x, z, r, speed) => (!s.broken && speed >= 1.5 && s.solid(x, z, r) ? (s.broken = true, 1.5) : 0);
        return s;
    };
    const fast = make();
    run(car({ v: 12 }), 1, { forward: 1 }, [], fast);
    assert.ok(fast.broken);
    const slow = make();
    const c = car({ x: 6 - 4.5 / 2 - 0.15 });
    run(c, 3, { forward: 1 }, [], slow);
    assert.ok(slow.broken && c.x > 6);
});

test('batida entre carros passa o embalo adiante e não deixa um dentro do outro', () => {
    const o = car({ x: 20, loose: null });
    o.onStrike = (q) => { q.loose ??= { vx: 0, vz: 0, w: 0, age: 0 }; return q; };
    const c = car({ v: 16 });
    run(c, 1.4, {}, [o]);
    assert.ok(o.loose.vx > 3 && c.v < 11);
    assert.ok(!(overlap(c, o)?.depth > 0.05));
    for (let i = 0; i < 600 && slide(o, 1 / 60, null); i++);
    assert.ok(o.x > 21 && c.damage > 0 && o.damage > 0);
});

test('acelerar contra um carro largado não sobe o velocímetro de nenhum dos dois', () => {
    const o = car({ x: 4.6, loose: null, wreck: true });
    const c = car();
    run(c, 8, { forward: 1 }, [o]);
    assert.ok(Math.abs(c.v) < 0.5, 'v ' + c.v);
    assert.equal(o.v, 0);
    assert.ok(c.x < 1);
});

test('atropela quem está no caminho, mas freia antes de uma criança', () => {
    const z = warpZ(0, -7);
    const hits = [];
    const person = (x, spared) => ({ x, z, type: 'person', spared, actor: {}, owner: { hit: (...a) => (hits.push(a), true) } });
    run(car({ v: 12 }), 2, {}, [person(12, false)]);
    assert.equal(hits.length, 1);
    const c = car({ v: 9 });
    run(c, 3, {}, [person(14, true)]);
    assert.equal(hits.length, 1);
    assert.ok(c.x + c.len / 2 <= 14.4);
});

test('desce em qualquer lugar pelo lado que tiver espaço', () => {
    const c = car({ z: warpZ(0, 90), yaw: 0.7 });
    const free = besideCar(c, null);
    assert.ok(free && free.side === 1);
    const tight = { solid: (x, z, r) => (x - c.x) * Math.cos(c.yaw) - (z - c.z) * Math.sin(c.yaw) > 1 - r };
    assert.equal(besideCar(c, tight).side, -1);
});

test('a batida de frente na lateral quebra só os vidros atingidos e identifica o alvo do quadro', () => {
    const c = car({ v: 21 });
    const o = car({ x: 3.18, yaw: 0, z: c.z - .38 });
    const loose = { ...o, loose: { vx: 0, vz: 0, w: 0, age: 0 } };
    o.onStrike = () => loose;
    driveFree(c, 1 / 30, {}, [o]);
    assert.equal(c.hitVehicle, loose);
    assert.equal(c.panes, 1);
    assert.ok(c.holes > 0 && !(c.holes & 1), 'trinca sem furo');
    assert.equal(loose.panes, 16);
    assert.ok(!loose.holes);
    driveFree(c, 1 / 60, {}, []);
    assert.equal(c.hitVehicle, null);
    assert.equal(c.hitX, undefined);
});

test('o empurrão contra uma barreira não deixa os dois carros sobrepostos', () => {
    const c = car({ v: 19 });
    const o = car({ x: 4.52, loose: { vx: 0, vz: 0, w: 0, age: 0 } });
    driveFree(c, 1 / 60, {}, [o], { solid: (x, z, r) => x + r > 6.78 });
    assert.ok(!overlap(c, o) || overlap(c, o).depth < 1e-6);
    assert.equal(o.x, 4.52);
});

test('no trecho livre os volumes fixos são consultados só uma vez por subpasso', () => {
    const c = car({ v: 12 });
    let checks = 0;
    driveFree(c, 1 / 60, {}, [], { solid: () => { checks++; return false; } });
    const r = .47 * c.wid;
    assert.equal(checks, 1 + Math.ceil((c.len - 2 * r) / (r * 1.1)));
});

test('encostar na lateral em paralelo não derruba, inclusive em marcha a ré e na quina', async () => {
    const { runOver } = await import(base + 'livre.js');
    const c = car({ yaw: 0, v: 14 });
    const speeds = [];
    const person = (w, u) => ({ x: c.x + w, z: c.z + u, owner: { hit(a, t, x, z, v) { speeds.push(v); return true; } } });
    runOver(c, [person(1.1, 1), person(1.14, 2.5), person(0, -2.3)]);
    c.v = -7;
    runOver(c, [person(1.1, -1), person(0, 2.4), person(0, -2.4)]);
    c.v = 0;
    c.loose = { vx: 4, vz: 15, w: 0 };
    runOver(c, [person(1.1, 1)]);
    assert.deepEqual(speeds, [7, 4]);
});

test('a pé, o raspão paralelo não machuca e o atropelamento interrompe a corrida', async () => {
    const { Esbarroes } = await import(base + 'esbarroes.js');
    const { outline } = await import(base + 'space.js');
    const c = car({ yaw: 0, v: 12 });
    const rect = {};
    outline(rect, c);
    const player = { x: c.x + 1, z: c.z + 1, vx: 0, vz: 0, tumble() { this.down = true; } };
    let injury = 0;
    const hits = new Esbarroes({ player, driver: { traffic: { footprints: [rect] } },
        brawl: { hurt(n) { injury += n; } }, audio: { bump() {} }, syncBikeUi() {} });
    hits.before(.016);
    assert.equal(injury, 0);
    Object.assign(player, { x: c.x, z: c.z + 2.4, vx: 6 });
    hits.before(.016);
    assert.equal(injury, 54);
    assert.ok(player.down);
});

test('o contato frontal perto da quina não depende da frequência de atualização', () => {
    for (const hz of [30, 60, 120, 240]) {
        const c = car({ kind: 5, len: 4.42, wid: 1.88, v: 42 });
        const speeds = [];
        const person = { x: 2.55, z: c.z + .6, type: 'person', owner: {
            hit(actor, type, x, z, speed) { speeds.push(speed); return true; }
        } };
        for (let i = 0; i < hz / 3; i++) driveFree(c, 1 / hz, {}, [person]);
        assert.equal(speeds.length, 1, hz + ' Hz');
        assert.ok(speeds[0] > 41);
    }
});

test('a pé, um passo longo do tráfego não transforma contato frontal em raspão', async () => {
    const { Esbarroes } = await import(base + 'esbarroes.js');
    const { outline } = await import(base + 'space.js');
    const c = car({ yaw: 0, v: 21 });
    const rect = {};
    outline(rect, c);
    const player = { x: c.x + .7, z: c.z + 1.8, tumble() { this.down = true; } };
    const hits = new Esbarroes({ player, driver: { traffic: { footprints: [rect] } },
        brawl: { hurt() {} }, audio: { bump() {} }, syncBikeUi() {} });
    hits.traffic();
    assert.ok(player.down);
});

test('na ponta do Deck, o guarda-corpo bloqueia a borda e libera o piso', () => {
    const x = DECK_BAR.x0 + 4;
    assert.equal(terrainStops(x, DECK_BAR.z1 - 2, .4), false);
    assert.equal(terrainStops(x, DECK_BAR.z1 - .2, .4), true);
    assert.equal(terrainStops(x, DECK_BAR.z0 - 1, .4), true);
});

test('pneu vazio puxa para o seu lado e aumenta o arrasto, inclusive depois de soltar o acelerador', () => {
    const intact = car({ v: 12 }), left = car({ v: 12, faults: 1 }), right = car({ v: 12, faults: 2 });
    for (const c of [intact, left, right]) run(c, .35, {});
    assert.ok(left.v < intact.v && right.v < intact.v);
    assert.ok(left.yaw > intact.yaw && right.yaw < intact.yaw);
    const repaired = car({ v: 12, faults: 0 });
    run(repaired, .35, {});
    assert.equal(repaired.v, intact.v);
    assert.equal(repaired.yaw, intact.yaw);
});
