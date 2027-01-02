import test from 'node:test';
import assert from 'node:assert/strict';
import './santos-three.mjs';
const { FRONT, REAR, PUNCTURES, occupant, places, puncture, validPunctures, crack, crashGlass, doorGlass, packFront, packRear, scars, seats, sidePane, trace } = await import('../labs/santos-orla-3d/src/tiros.js');
const { carBody, carTop } = await import('../labs/santos-orla-3d/src/cars.js');

const body = { L: 4.5, W: 1.78, belt: 0.88, roof: 1.45, ground: 0.19 };
const top = (u) => carTop(1, u);
const car = (o) => ({ x: 0, z: 0, y: 0, yaw: 0, kind: 1, crew: 0.5, ...o });
const aim = (from, to) => {
    const d = to.map((v, i) => v - from[i]), n = Math.hypot(...d);
    return [{ x: from[0], y: from[1], z: from[2] }, { x: d[0] / n, y: d[1] / n, z: d[2] / n }];
};

test('pela janela do motorista a bala estoura o vidro e acerta quem dirige', () => {
    const c = car();
    const hit = trace(c, body, top, ...aim([4, 1.25, 0.2], [0.355, 1.1, 0.17]), 0);
    assert.equal(hit.pane, 4);
    assert.equal(hit.victim, 0);
    assert.equal(crack(c, hit, body), 'estoura');
    assert.equal(crack(c, hit, body), '');
});

test('o para-brisa fica no lugar sem repetir a quebra em um furo aberto', () => {
    const c = car();
    const hit = trace(c, body, top, ...aim([0.2, 1.4, 6], [0.355, 1.1, 0.17]), 0);
    assert.equal(hit.pane, FRONT);
    assert.equal(crack(c, hit, body), 'trinca');
    const one = c.holes;
    assert.equal(crack(c, hit, body), '');
    assert.equal(c.holes, one);
    crack(c, { ...hit, at: [-.4, 1.13, .8] }, body);
    assert.ok(one > 0 && one < 256 && c.holes > 255 && c.holes < 65536);
});

test('por trás quebra o vidro traseiro; no capô e na porta não há vidro', () => {
    assert.equal(trace(car(), body, top, ...aim([0, 1.35, -6], [0, 1.2, 0]), 0).pane, REAR);
    assert.equal(trace(car(), body, top, ...aim([0, 2.2, 6], [0, 0.7, 1.7]), 0).pane, 0);
    const door = trace(car(), body, top, ...aim([4, 0.7, 0.17], [0.355, 0.75, 0.17]), 0);
    assert.equal(door.pane, 0);
    assert.equal(door.victim, 0);
});

test('o carro girado dá o mesmo resultado, e carro vazio não tem vítima', () => {
    const hit = trace(car({ yaw: Math.PI / 2, x: 100, z: -8 }), body, top, ...aim([100.17, 1.25, -12], [100.17, 1.1, -8.355]), 0);
    assert.equal(hit.pane, 4);
    assert.equal(hit.victim, 0);
    assert.equal(trace(car({ crew: 0 }), body, top, ...aim([4, 1.25, 0.2], [0.355, 1.1, 0.17]), 0).victim, -1);
});

test('piloto de moto: acerta o tronco, erra por cima e pela roda', () => {
    const moto = carBody('moto');
    const c = car({ kind: 8 });
    assert.equal(trace(c, moto, () => 1, ...aim([5, 1.3, -0.1], [0, 1.2, -0.1]), 0).victim, 0);
    assert.equal(trace(c, moto, () => 1, ...aim([5, 2.6, -0.1], [0, 2.4, -0.1]), 0).victim, -1);
    assert.equal(trace(c, moto, () => 1, ...aim([5, 0.3, 0.7], [0, 0.3, 0.7]), 0).victim, -1);
});

test('o pacote do shader sobrevive ao float de 32 bits', () => {
    for (const frontDent of [0, 0.5, 1]) for (const dead of [0, 1, 15]) {
        const c = { frontDent, rearDent: frontDent, panes: 63, holes: 65535, dead };
        const y = Math.fround(packFront(c, 7)), z = Math.fround(packRear(c));
        assert.equal(Math.floor(y + 0.004), 63 + 64 * 7 + 512 * dead);
        assert.equal(Math.floor(z + 0.004), 65535);
        assert.ok(Math.abs(y - Math.floor(y) - Math.min(0.97, frontDent)) < 0.01);
    }
});

test('as marcas acompanham o carro e os lugares não mudam', () => {
    const c = car({ crew: 0.31, panes: 4, holes: 9 });
    assert.equal(scars(c, {}).panes, 4);
    assert.equal(scars({}, { panes: 4 }).panes, 0);
    assert.equal(seats(c), seats({ ...c }));
    assert.equal(seats(car({ crew: 0 })), 0);
});

test('a lateral quebrada continua aberta no embarque, motos e conversível não têm janelas', () => {
    const c = car({ len: 4.5, wid: 1.78 });
    crashGlass(c, .9, .3, 5);
    assert.ok(doorGlass(c, 1));
    crashGlass(c, .9, .3, 8);
    assert.ok(!doorGlass(c, 1) && doorGlass(c, -1));
    for (const kind of [6, 8]) {
        const other = car({ kind, len: 4.5, wid: 1.78 });
        crashGlass(other, -.9, .3, 14);
        crashGlass(other, 0, -2, 14);
        assert.ok(!other.panes && !doorGlass(other, -1));
    }
});

test('o vidro traseiro de ônibus não é confundido com o para-brisa', () => {
    const bus = { L: 12.1, W: 2.52, roof: 3.08, ground: .34, belt: 1.36 };
    const hit = trace(car({ kind: 3 }), bus, u => carTop(3, u), ...aim([0, 2.3, -9], [0, 2.3, 0]));
    assert.equal(hit.pane, REAR);
});

test('o para-brisa conserva as quatro marcas mais recentes em ordem', () => {
    const c = car();
    const fire = x => crack(c, { pane: FRONT, at: [x, 1.16, .7] }, body);
    fire(-.52);
    const first = c.holes;
    fire(.05);
    const second = c.holes & 255;
    fire(.52);
    assert.equal(c.holes >>> 16, first);
    assert.equal((c.holes >>> 8) & 255, second);
    assert.notEqual(c.holes & 255, first);
    fire(-.25);
    assert.equal(c.holes >>> 24, first);
    assert.equal(packRear(c), c.holes & 65535);
    fire(.24);
    assert.equal(c.holes >>> 24, second);
});

test('uma pancada deixa a trinca sem furo e um disparo posterior só perfura o ponto atingido', () => {
    const c = car({ len: 4.5, wid: 1.78 });
    crashGlass(c, .25, 2, 11);
    const first = c.holes;
    assert.ok(first && !(first & 1));
    const hit = { pane: FRONT, at: [.25, body.belt + .6 * 3 / 7, .7] };
    assert.equal(crack(c, hit, body), 'trinca');
    assert.equal(c.holes, first + 1);
    crashGlass(c, .25, 2, 11);
    assert.equal(c.holes, first + 1);
    crashGlass(c, -.31, 2, 11);
    assert.equal(c.holes >>> 8, first + 1);
});

test('marcas próximas conservam a posição fina e um furo na fronteira só abre uma vez', () => {
    const c = car();
    const fire = x => crack(c, { pane: FRONT, at: [x, 1.175, .7] }, body);
    assert.equal(fire(-.001), 'trinca');
    assert.equal(fire(.001), '');
    assert.equal(fire(-.055), 'trinca');
    assert.equal(fire(-.055), '');
    const fine = c.holeOffsets;
    const x = (((c.holes >> 1) & 15) + ((fine << 28) >> 28) / 14) / 15 * 1.82 - .91;
    const y = (((c.holes >> 5) & 7) + ((fine << 24) >> 28) / 14) / 7 * .6 + body.belt;
    assert.ok(Math.abs(x + .055) < .005 && Math.abs(y - 1.175) < .005);
    assert.equal(scars(c, {}).holeOffsets, fine);
});

test('o ônibus tem dezesseis janelas laterais independentes sem afetar passageiros nem amassados', () => {
    const c = car({ kind: 3, len: 12.1, wid: 2.52 });
    for (const side of [-1, 1]) {
        for (let i = 0; i < 8; i++) {
            assert.ok(doorGlass(c, side));
            const pane = sidePane(side, -5.07 + 1.44 * i, c.kind);
            assert.equal(crack(c, { pane }, body), 'estoura');
            assert.equal(crack(c, { pane }, body), '');
        }
        assert.ok(!doorGlass(c, side));
    }
    assert.equal(c.panes, 0x3fffc);
    assert.equal(packFront(c, 5), 60 + 5 * 64);
});

test('a patrulha usa a trajetória da traçante até a cabine na frente do ônibus', async () => {
    const { Luta } = await import('../labs/santos-orla-3d/src/luta.js');
    const { Object3D, Vector3 } = await import('three');
    const { warpZ } = await import('../labs/santos-orla-3d/src/config.js');
    const bus = car({ z: warpZ(0, -8), kind: 3, v: 0 });
    const player = { ...bus, vehicle: bus };
    const state = { level: 3, seen: true, officers: [{ x: -20, z: bus.z, ready: true, trigger: 0 }] };
    const tracer = new Object3D();
    let shot;
    const traffic = { hit(c, ux, uz, from, dir) { shot = { from, dir }; return { open: true }; } };
    const app = { player, patrol: { state, prison: {} }, effects: { muzzle() {} }, audio: { shot() {} }, world: { parts: { traffic } } };
    const fight = Object.assign(Object.create(Luta.prototype), { app, tracer, line: new Vector3() });
    fight.police(.02);
    assert.equal(shot.from.x, -19.3);
    const start = tracer.position.clone().addScaledVector(shot.dir, -.5 * tracer.scale.y);
    const end = tracer.position.clone().addScaledVector(shot.dir, .5 * tracer.scale.y);
    assert.ok(start.distanceTo(shot.from) < 1e-6);
    assert.ok(end.z - bus.z > 3.3 && end.y > 1.6);
});

test('o banco mais perto bloqueia o seguinte, salvo se vazio ou já desocupado', () => {
    const c = car();
    const through = [-2, .87, .166], d = [1, 0, 0];
    assert.equal(occupant(c, body, through, d, 1).victim, 1);
    assert.equal(occupant(c, body, through, d, 0).victim, 0);
    assert.equal(occupant(c, body, through, d, 1, 1.2), null);
    assert.equal(occupant(c, body, [-2, 1.18, .206], d, 1).head, true);
    assert.equal(occupant(c, body, [-2, 1.18, .5], d, 1), null);
    for (const kind of [5, 6]) assert.ok(seats(car({ kind })) < 2);
});

test('as 24 posições do salão do ônibus usam a mesma máscara de lugares da renderização', () => {
    const c = car({ kind: 3, crew: .42 });
    const bus = carBody('bus');
    const spots = places(bus, 'bus');
    const passengers = seats(c);
    assert.equal(spots.length, 25);
    assert.ok(passengers > 0xffff);
    for (let id = 1; id <= 24; id++) {
        const [x, y, z] = spots[id];
        const hit = occupant(c, bus, [1.6 * Math.sign(x), y, z], [-Math.sign(x), 0, 0], passengers, 1);
        assert.equal(hit?.victim, passengers & 1 << (id - 1) ? id : undefined);
    }
    c.left = passengers;
    assert.equal(seats(c), 0);
    assert.equal(occupant(c, bus, [1.6, 1.71, 4.87], [-1, 0, 0], 0)?.victim, 0);
    assert.equal(packFront(c, 0xffffff), packFront(c, 7));
});

test('os danos dos pneus e das luzes persistem além da fila de perfurações', () => {
    const c = car();
    assert.equal(puncture(c, [.84,.19,1.22], 2), true);
    assert.equal(puncture(c, [.84,.19,1.221], 2), false);
    assert.equal(c.faults, 1);
    puncture(c, [-.6,.65,-2.11], 3);
    assert.equal(c.faults, 129);
    const old = c.punctures;
    for (let i = 0; i < 28; i++) puncture(c, [.85,.54,.02 * i]);
    assert.equal(old.length, 8);
    assert.equal(c.punctures.length, 4 * PUNCTURES);
    assert.deepEqual(c.punctures.slice(0, 4), [.85,.54,.02 * 27,1]);
    const next = scars(c, {});
    assert.equal(next.faults, 129);
    assert.ok(validPunctures(next.punctures));
    assert.ok(validPunctures(undefined));
    for (const bad of [null, [0,1,2], [1,2,3,0], [NaN,1,2,3], [1,2,99,1], new Array(4 * PUNCTURES + 4).fill(1)]) assert.ok(!validPunctures(bad));
    scars({}, next);
    assert.equal(next.punctures, null);
    assert.equal(next.faults, 0);
    const bike = car({ kind: 8 });
    puncture(bike, [-.04,.3,-.63], 2);
    assert.equal(bike.faults, 12);
});

test('malha do piloto separa braço, capacete e os espaços vazios, sem incluir a mochila', async () => {
    const { BufferGeometry, Float32BufferAttribute, Ray, Vector3 } = await import('three');
    const { Motociclistas } = await import('../labs/santos-orla-3d/src/piloto.js');
    const gear = new BufferGeometry(), body = new BufferGeometry();
    const face = y => [0,y,-.12, 0,y+.21,0, 0,y,.12];
    body.setAttribute('position', new Float32BufferAttribute(face(1.1), 3));
    body.setAttribute('skinIndex', new Float32BufferAttribute([6,6,6], 1));
    body.userData.rider = { avatar: 'h2', shell: 123 };
    gear.setAttribute('position', new Float32BufferAttribute([...face(1.4), ...face(.9)], 3));
    gear.userData.helmetCount = 3;
    const riders = new Motociclistas(null, 1);
    riders.lots = { 8: [[[{ geometry: body }, { geometry: gear }]]] };
    const pilot = { kind: 8, plateId: 1, v: 5, lane: {} };
    const hit = (y, limit = 6) => riders.contact(pilot, new Ray(new Vector3(4,y,0), new Vector3(-1,0,0)), limit);
    assert.equal(hit(1.22)?.part, 'arm');
    assert.equal(hit(1.51)?.part, 'head');
    assert.equal(hit(1.51)?.avatar, 'h2');
    assert.equal(hit(.99), null);
    assert.equal(hit(1.34), null);
    assert.equal(hit(1.51, 3.5), null);
});
