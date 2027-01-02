import './santos-three.mjs';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const { Matrix4, Ray, Vector3 } = await import('three');
const { Acao, Impact } = await import('../labs/santos-orla-3d/src/acao.js');
const { personSurface, aimCenter } = await import('../labs/santos-orla-3d/src/alvos.js');
const { Reacoes, fallenBike } = await import('../labs/santos-orla-3d/src/queda.js');
const { BODY_TEXEL, CLOTH_TEXEL, bodyOf, coveredByCloth, stampCloth } = await import('../labs/santos-orla-3d/src/corpo.js');
const { Corpos } = await import('../labs/santos-orla-3d/src/corpos.js');
const { Crowd } = await import('../labs/santos-orla-3d/src/crowd.js');
const { warpZ, worldGroundY } = await import('../labs/santos-orla-3d/src/config.js');
const { parseAvatar, addCrowdKind, createAvatarHuman } = await import('../labs/santos-orla-3d/src/avatars.js');
const { bikeGeometry, ride, HUB, AXLE_Y } = await import('../labs/santos-orla-3d/src/bike.js');
const { pilot } = await import('../labs/santos-orla-3d/src/piloto.js');
const { carBody } = await import('../labs/santos-orla-3d/src/cars.js');

const bytes = await readFile(new URL('../labs/santos-orla-3d/assets/gente/h1.bin', import.meta.url));
const avatar = parseAvatar(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
avatar.info = avatar.meta;
avatar.normalMap = avatar.map = null;
const bike = bikeGeometry(), scooter = carBody('patinete').geometry;
function setup(caution = .4) {
    const crowd = new Crowd(2);
    addCrowdKind(crowd, 'h1', avatar, [0, 1, 2]);
    const look = { kind: 'h1', height: 1.75, tint: [1, 0, 1] };
    const p = { who: 70, h: crowd.add(look), pedestrian: 'via-70', caution };
    const other = { who: 71, h: crowd.add(look), pedestrian: 'via-71', caution };
    const life = new Reacoes();
    const commit = (o = p) => {
        crowd.write(o.h);
        crowd.show(o.h, 3, false);
    };
    life.begin(0);
    life.register(p);
    crowd.begin();
    commit();
    return { p, other, life, crowd, commit };
}

test('o acerto segue a pose de cada linha da multidão e deixa passar o raio entre as pernas', () => {
    const { p, other, crowd, commit, life } = setup();
    const hit = (x, y) => personSurface(p, 'person', new Ray(new Vector3(x, y, 3), new Vector3(0, 0, -1)), 5);
    assert.equal(hit(0, .33), null);
    assert.equal(hit(.24, 1.68), null);
    assert.equal(hit(.095, .33).part, 'leg');
    assert.equal(hit(0, 1.3).part, 'body');
    assert.equal(hit(0, 1.65).part, 'head');
    assert.equal(hit(.49, 1.55), null);
    assert.ok(life.pointed(p, 0, 2));
    life.begin(.61);
    life.register(p);
    life.pointed(p, 0, 2);
    life.pose(p);
    commit();
    const hand = new Vector3().setFromMatrixPosition(crowd.joints[7].world);
    assert.ok(hand.y > 1.57);
    crowd.begin();
    other.h.object.position.set(-3, 0, 0);
    life.register(other);
    commit(other);
    assert.equal(hit(hand.x, hand.y).part, 'arm');
    assert.equal(hit(-3, 1.29), null);
    life.register(p);
    assert.equal(hit(0, 1.3), null, 'pose anterior descartada se a pessoa saiu de cena');
});

test('a patrulha usa sua malha articulada sem a caixa vazia acima do ombro', () => {
    const o = { h: createAvatarHuman(avatar) };
    const ray = new Ray(new Vector3(.24, 1.6, 3), new Vector3(0, 0, -1));
    assert.equal(personSurface(o, 'officer', ray, 10), null);
    ray.origin.x = 0;
    assert.equal(personSurface(o, 'officer', ray, 10).part, 'head');
});

test('apontar sem disparar exige linha de visão, não inicia assalto e a reação se desfaz', () => {
    const { p, life, commit } = setup();
    const z = warpZ(0, 0), y = worldGroundY(0, z);
    const player = { x: 0, y, z, space: { solid: () => false } };
    p.h.object.position.set(4, y, z);
    p.h.object.rotation.y = -Math.PI / 2;
    commit();
    const blockers = [{ x: 2, z, r: .25, h: 3 }];
    const traffic = { cars: [], forEachParked() {} };
    life.spared = () => false;
    const world = { blockers: () => blockers, parts: { life, traffic } };
    const app = { player, world, patrol: { state: { officers: [] } } };
    const k = { app, cast: new Impact(app), side: new Vector3(), tall: new Vector3(), tmp: new Vector3() };
    const warn = () => Acao.prototype.warn.call(k, new Vector3(0, y + 1.65, z), new Vector3(1, 0, 0));
    warn();
    assert.ok(!p.aimFear);
    blockers.length = 0;
    warn();
    assert.equal(p.aimFear.kind, 'hands');
    assert.ok(!p.threat);
    life.begin(1);
    assert.ok(!p.aimFear);
    assert.equal(life.active.size, 0);
});

test('há quem proteja o rosto, fuja ou não tenha visto a ameaça', () => {
    for (const [caution, kind] of [[.82, 'duck'], [.14, 'run']]) {
        const { p, life, commit } = setup(caution);
        let escape;
        life.onEscape = who => { escape = who; };
        assert.equal(life.pointed(p, 0, -8), false);
        assert.equal(life.pointed(p, 0, 4), true);
        assert.equal(p.aimFear.kind, kind);
        life.begin(.58);
        if (kind === 'run') {
            assert.equal(escape, p);
            assert.ok(!p.aimFear);
        } else {
            life.register(p);
            life.pointed(p, 0, 4);
            life.pose(p);
            commit();
            assert.ok(aimCenter(p, new Vector3()).y < 1.1);
            life.startle(0, 3);
            assert.ok(!p.aimFear);
            assert.ok(p.alarm);
        }
    }
});

test('a roda, os vãos e o condutor da ciclovia têm contatos distintos', () => {
    for (const cycle of [bike, scooter]) {
        const { p, commit } = setup();
        p.cycle = cycle;
        if (cycle === bike) ride(p.h, .2);
        else pilot(p.h, 'patinete');
        commit();
        const ray = new Ray(new Vector3(3, 1.31, 0), new Vector3(-1, 0, 0));
        assert.ok(['body', 'arm'].includes(personSurface(p, 'bike', ray, 6)?.part));
        if (cycle === bike) {
            ray.origin.set(3, AXLE_Y, HUB);
            assert.equal(personSurface(p, 'bike', ray, 6).part, 'frame');
            ray.origin.set(3, .075, 0);
            assert.equal(personSurface(p, 'bike', ray, 6), null);
        } else {
            ray.origin.set(3, .055, .82);
            assert.equal(personSurface(p, 'bike', ray, 6), null);
        }
    }
});

test('uma derrapagem preserva o impulso e o apoio da peça sem depender do FPS', () => {
    for (const cycle of [bike, scooter]) {
        const frames = [];
        for (const fps of [30, 60, 120]) {
            const { p, life } = setup();
            Object.assign(p, { x: 0, cur: 6, cycle });
            p.h.object.rotation.y = Math.PI / 2;
            life.register(p, 'bike');
            assert.ok(life.hit(p, 'bike', 0, 1, 5, 'frame'));
            for (let i = 0; i < fps; i++) {
                life.begin(1 / fps);
                p.h.object.position.set(p.x, 0, 0);
                life.register(p, 'bike');
            }
            const frame = fallenBike(p, new Matrix4(), new Vector3(), new Vector3(1, 1, 1));
            frames.push(frame);
            assert.ok(frame.elements[12] > p.h.object.position.x + .8);
            assert.ok(frame.elements[14] * p.h.object.position.z < 0);
            const a = cycle.attributes.position, v = new Vector3();
            let low = Infinity;
            for (let i = 0; i < a.count; i++) low = Math.min(low, v.fromBufferAttribute(a, i).applyMatrix4(frame).y);
            assert.ok(Math.abs(low) < .001);
            life.begin(5);
            assert.equal(p.fall, null);
            assert.ok(p.x > 3.5);
        }
        for (const frame of frames) assert.ok(frame.elements.every((v, i) => Math.abs(v - frames[0].elements[i]) < .001));
    }
});

test('obstáculos limitam o deslocamento e uma queda por lesão no braço permite recuperação', () => {
    const { p, life } = setup();
    p.cur = 7;
    p.h.object.rotation.y = Math.PI / 2;
    life.begin(0, null, { solid: x => x > 1 });
    life.register(p, 'bike');
    assert.ok(life.hit(p, 'bike', 0, 1, 8, 'shot', 'arm'));
    life.begin(2);
    assert.ok(p.x <= 1 && p.x > .8 && !p.fall.dead);
    life.begin(7);
    assert.equal(p.fall, null);
    life.register(p);
    assert.ok(life.hit(p, 'person', 0, 1, 12, 'rider', 'body'));
    assert.ok(p.fall.dead && p.fall.slide > 3 && p.fall.fly > 0);
});

test('uma testemunha próxima só percebe a ameaça persistente se enxergar o jogador', () => {
    for (const blocked of [true, false]) {
        const { life, other, p } = setup();
        let warnings = 0;
        life.onEscape = who => { assert.equal(who, other); warnings++; };
        other.h.object.position.x = 1;
        for (let i = 0; i < 15; i++) {
            life.begin(.13, null, { solid: x => blocked && x > .5 });
            life.register(p);
            life.register(other);
            life.pointed(p, 0, 4);
            if (i < 7) assert.equal(warnings, 0);
        }
        assert.equal(warnings, blocked ? 0 : 1);
    }
});

test('um tiro no cubo da roda desestabiliza a bicicleta sem ferir o condutor', () => {
    const { life, p, commit } = setup();
    const z = warpZ(0, 0), y = worldGroundY(0, z);
    const player = { x: 3, y, z: z + HUB, space: { solid: () => false } };
    const traffic = { cars: [], forEachParked() {} };
    const app = { player, world: { parts: { life, traffic }, blockers: () => [] }, patrol: { state: { officers: [] } } };
    p.h.object.position.set(0, y, z);
    Object.assign(p, { cycle: bike, cur: 5 });
    life.spared = () => false;
    life.begin(.016);
    life.register(p, 'bike');
    ride(p.h, .2);
    commit();
    const dir = new Vector3(-1, 0, 0);
    const hit = new Impact(app).trace(new Vector3(player.x, y + AXLE_Y, player.z), dir, 8);
    assert.equal(hit.type, 'cycle');
    Acao.prototype.react.call({ app }, hit, null, dir);
    assert.ok(p.fall && !p.fall.shot && !p.fall.dead);
    assert.ok(p.fall.motion.speed > 0);
});

test('a marca de tecido usa a coordenada de repouso e não muda de lugar ao cair ou trocar a malha', () => {
    const { life, p, crowd, commit } = setup();
    const look = { kind: 'h1', height: 1.75, tint: [1, 0, 1], body: bodyOf(70, avatar.meta, 'rua', {}) };
    p.kind = look.kind;
    crowd.dress(p.h, look);
    p.h.object.position.set(52, 2.6, -25);
    p.h.object.rotation.y = Math.PI / 2;
    commit();
    const dir = new Vector3(-1, 0, 0);
    const ray = new Ray(new Vector3(56, 3.82, -25), dir);
    const surface = personSurface(p, 'person', ray, 6);
    assert.equal(surface.part, 'body');
    const [x, y, z, region] = surface.cloth;
    assert.ok(Math.abs(x) < .001 && Math.abs(y - 1.22) < .015 && z > .04 && z < .25);
    assert.equal(region, 1);
    const app = { player: { x: 56, z: -25 }, world: { parts: { life } } };
    const hit = { type: 'person', entity: p, point: ray.at(surface.distance, new Vector3()), surface };
    const flag = (BODY_TEXEL - 1) * 4 + 3;
    const mark = () => [...p.h.palette.slice(CLOTH_TEXEL * 4, CLOTH_TEXEL * 4 + 4)];
    life.spared = () => true;
    Acao.prototype.react.call({ app }, hit, null, dir);
    assert.equal(p.h.palette[flag], 0);
    life.spared = () => false;
    Acao.prototype.react.call({ app }, hit, null, dir);
    assert.equal(p.h.palette[flag], 1);
    assert.deepEqual(mark(), surface.cloth.map(Math.fround));
    const near = p.h.shape;
    life.begin(.53);
    life.register(p);
    life.pose(p);
    crowd.write(p.h);
    crowd.show(p.h, 35, false);
    assert.notEqual(near, p.h.shape);
    assert.deepEqual(mark(), surface.cloth.map(Math.fround));
    const fallen = new Corpos([], () => {});
    fallen.keep(p);
    crowd.dress(p.h, look);
    assert.equal(p.h.palette[flag], 0, 'o próximo ocupante da linha nasce com a roupa limpa');
    stampCloth(p.h, fallen.list[0].fall.cloth);
    assert.equal(p.h.palette[flag], 1, 'a memória da rua preserva a peça original');
    assert.deepEqual(mark(), surface.cloth.map(Math.fround));
});

test('o recorte de tecido evita braços, pele, rostos, trajes de banho e a barra do short', () => {
    const shirt = { x: .02, y: 1.17 }, pants = { x: .075, y: .81 };
    const look = { hem: .665 };
    assert.ok(coveredByCloth('h2', look, 'body', shirt));
    assert.ok(coveredByCloth('m2', look, 'leg', pants));
    assert.ok(!coveredByCloth('m2', look, 'leg', { x: .086, y: .672 }));
    assert.ok(!coveredByCloth('h1', look, 'arm', shirt));
    assert.ok(!coveredByCloth('m2', look, 'head', shirt));
    assert.ok(!coveredByCloth('h2', look, 'body', { x: .01, y: 1.35 }));
    for (const kind of ['h5', 'm5', 'c1', 'm4', 'desconhecido']) {
        assert.ok(!coveredByCloth(kind, look, 'body', shirt));
        assert.ok(!coveredByCloth(kind, look, 'leg', pants));
    }
});

test('as duas bordas da manga continuam juntas ao deformar um avatar com costura de UV', async () => {
    const bytes = await readFile(new URL('../labs/santos-orla-3d/assets/gente/h3.bin', import.meta.url));
    const jacket = parseAvatar(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const { crowdGeometry } = await import('../labs/santos-orla-3d/src/avatars.js');
    for (const lod of jacket.lods) {
        const { position, normal, aBareN } = crowdGeometry(lod, jacket.meta).attributes;
        const seen = new Map();
        let seams = 0;
        for (let i = 0; i < position.count; i++) {
            if (position.getY(i) < .91 || position.getY(i) > 1.39) continue;
            const key = new Vector3().fromBufferAttribute(position, i).toArray().join();
            const pair = seen.get(key);
            if (pair === undefined) seen.set(key, i);
            else {
                seams++;
                for (const n of [normal, aBareN]) {
                    assert.deepEqual(new Vector3().fromBufferAttribute(n, i), new Vector3().fromBufferAttribute(n, pair));
                }
            }
        }
        assert.ok(seams > 0);
    }
});
