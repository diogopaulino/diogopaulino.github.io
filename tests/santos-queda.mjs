import './santos-three.mjs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const { Matrix4, Vector3 } = await import('three');
const { Reacoes, fallenBike } = await import('../labs/santos-orla-3d/src/queda.js');
const { createHuman, poseHuman } = await import('../labs/shared/gfx/human.js');

function fixture() {
    const player = { x: 0, z: 0 };
    const crowd = new Reacoes();
    const walker = { h: createHuman() };
    const rider = { h: createHuman(), cur: 5 };
    walker.h.object.position.set(1, 0, 2);
    rider.h.object.position.set(2, 0, 0);
    const space = { solid: () => false };
    const update = (dt) => {
        crowd.begin(dt, player, space);
        crowd.register(walker);
        crowd.register(rider, rider.taken ? 'person' : 'bike');
    };
    update(0);
    return { player, crowd, walker, rider, update, space };
}

test('um impacto interrompe novos acertos, assusta testemunhas e permite levantar', () => {
    const { crowd, walker, rider, update, space } = fixture();
    space.solid = (x) => x > 1.52;
    assert.equal(crowd.hit(walker, 'person', 1, 0, 18), true);
    assert.ok(walker.fall.slide <= 0.52);
    assert.equal(crowd.hit(walker, 'person', 1, 0, 18), false);
    const active = [];
    crowd.forEachTarget((p) => active.push(p));
    assert.deepEqual(active, [rider]);
    update(0.65);
    poseHuman(walker.h);
    crowd.pose(walker);
    assert.ok(walker.h.bones.hips.position.y < 0.21);
    poseHuman(rider.h);
    crowd.pose(rider);
    assert.notEqual(rider.h.bones.head.rotation.y, 0);
    update(2);
    assert.equal(rider.alarm, null);
    assert.ok(walker.fall);
    update(3);
    assert.equal(walker.fall, null);
    assert.equal(crowd.hit(walker, 'person', -1, 0, 3), true);
});

test('após amortecer a queda, mãos, calcanhares e cabeça repousam próximos do solo', () => {
    for (const s of [-1, 1]) {
        const { crowd, walker, update } = fixture();
        crowd.hit(walker, 'person', s, 0, 11);
        update(1.1);
        poseHuman(walker.h);
        crowd.pose(walker);
        walker.h.object.updateMatrixWorld(true);
        for (const name of ['handL', 'handR', 'footL', 'footR', 'head']) {
            const height = walker.h.bones[name].matrixWorld.elements[13];
            assert.ok(height >= 0 && height <= 0.2, name + ' a ' + height + ' m');
        }
    }
});

test('o quadro da bike se inclina durante a queda e só pode ser usado após a recuperação', () => {
    const { crowd, rider, update } = fixture();
    assert.ok(crowd.hit(rider, 'bike', 0.8, 0.6));
    update(0.75);
    const m = fallenBike(rider, new Matrix4(), new Vector3(), new Vector3(1, 1, 1));
    assert.ok(m.elements.every(Number.isFinite));
    assert.ok(Math.abs(m.elements[5]) < 0.2);
    assert.equal(crowd.nearBike(0, 0), null);
    update(5);
    assert.equal(crowd.nearBike(0, 0), rider);
});

test('a transferência confere distância e barreira, não duplica a bike e mantém a pessoa', () => {
    const { crowd, rider, space, player, update } = fixture();
    assert.equal(crowd.nearBike(-1, 0), null);
    space.solid = (x) => x > 0.5 && x < 1.5;
    assert.equal(crowd.nearBike(0, 0), null);
    space.solid = () => false;
    const offer = crowd.nearBike(0, 0);
    assert.equal(offer, rider);
    player.x = -5;
    assert.equal(crowd.takeBike(offer), false);
    player.x = 0;
    assert.equal(crowd.takeBike(offer), true);
    assert.equal(crowd.takeBike(offer), false);
    update(0.3);
    assert.equal(crowd.nearBike(0, 0), null);
    let type;
    crowd.forEachTarget((p, k) => { if (p === rider) type = k; });
    assert.equal(type, 'person');
    crowd.begin(0.1, player, space);
    assert.equal(crowd.hit(rider, 'person', 1, 0, 8), false, 'alvo fora da janela ativa');
});

test('troca de bicicleta mantém a cor do quadro e devolve a pintura original ao desmontar', async () => {
    const { Color } = await import('three');
    const { SharedBike } = await import('../labs/santos-orla-3d/src/bike.js');
    const { BIKE } = await import('../labs/santos-orla-3d/src/config.js');
    const { crowd, player, rider, update } = fixture();
    player.bike = new SharedBike(BIKE.color, BIKE.accent);
    const attr = player.bike.object.geometry.attributes.color;
    const original = attr.array.slice();
    rider.color = new Color(0x22aa88);
    assert.equal(crowd.takeBike(rider), true);
    player.riding = true;
    update(0.2);
    assert.equal(new Color().fromBufferAttribute(attr, 0).getHex(), rider.color.getHex());
    player.riding = false;
    update(0.2);
    assert.deepEqual(attr.array, original);
});

// Móveis leves da areia. O formato das peças vem do mesmo lote usado no setor.
const { MeshBasicMaterial } = await import('three');
const { StaticBatch } = await import('../labs/santos-orla-3d/src/batch.js');
const { P } = await import('../labs/santos-orla-3d/src/props.js');
const { plasticSet } = await import('../labs/santos-orla-3d/src/areia.js');
const { warpZ, worldGroundY } = await import('../labs/santos-orla-3d/src/config.js');
const { SolidMap } = await import('../labs/santos-orla-3d/src/space.js');
const { furniture } = await import('../labs/santos-orla-3d/src/quebra.js');

function lightItem(key, speed, wall = false) {
    const batch = Object.assign(Object.create(StaticBatch.prototype), { slices: new Map(), map: {}, material: new MeshBasicMaterial() });
    const x = -1350, z = warpZ(x, 134);
    const item = { x, z: 134, y: worldGroundY(x, z), ry: .17 };
    const { table, chair } = plasticSet(P);
    const parts = key === 'tables' ? table : key === 'coolers' ? [P.box(.53, .38, .37, 0, .19, 0, 0xffffff)] : chair;
    const options = { day: true, removable: true };
    if (key === 'chairs') {
        // O tecido e os pés da cadeira de praia são gravados em duas faixas do lote.
        const frame = { ...item };
        item.extra = [frame];
        batch.add(parts.slice(0, 6), [item], options);
        batch.add(parts.slice(6), [frame], options);
    } else batch.add(parts, [item], options);
    const { root } = batch.build();
    const map = new SolidMap(x - 20);
    const fx = furniture(root, { benches: [], bins: [], [key]: [item] }, map);
    if (wall) map.fill({ x0: x + .9, x1: x + 1, z0: z - 1, z1: z + 1 });
    assert.ok(map.breakAt(x, z, .2, speed, 1));
    const meshes = root.children.filter(o => o.name === 'peça caída');
    assert.equal(meshes.length, key === 'chairs' ? 2 : 1);
    assert.equal(meshes.reduce((n, o) => n + o.geometry.index.count, 0), parts.reduce((n, g) => n + g.index.count, 0));
    return { fx, meshes, x, z };
}

function groundGap(meshes) {
    const v = new Vector3();
    let gap = Infinity;
    for (const mesh of meshes) {
        const a = mesh.geometry.attributes.position;
        for (let i = 0; i < a.count; i++) {
            v.fromBufferAttribute(a, i).applyQuaternion(mesh.quaternion).add(mesh.position);
            gap = Math.min(gap, v.y - worldGroundY(v.x, v.z));
        }
    }
    return gap;
}

test('cadeira, mesa e cooler não disparam nem saltam para a pose final em um choque forte', () => {
    for (const key of ['chairs', 'plasticSeats', 'tables', 'coolers']) {
        const { fx, meshes, x } = lightItem(key, 42);
        const [m, pair] = meshes, prev = m.position.clone(), q = m.quaternion.clone();
        for (let i = 0; i < 120; i++) {
            fx.update(i / 60, 1 / 60);
            assert.ok(prev.distanceTo(m.position) < .12, key);
            assert.ok(q.angleTo(m.quaternion) < .09, key);
            prev.copy(m.position);
            q.copy(m.quaternion);
            if (pair) {
                assert.ok(pair.position.equals(m.position));
                assert.ok(pair.quaternion.equals(m.quaternion));
            }
        }
        assert.ok(m.position.x - x > .5 && m.position.x - x < 2.5);
        assert.ok(Math.abs(groundGap(meshes)) < .012, key);
        assert.ok(Math.abs(m.quaternion.w - Math.SQRT1_2) < .001);
        fx.update(2, 6);
        assert.ok(prev.equals(m.position) && q.equals(m.quaternion));
    }
});

test('o cooler balança sem tombar em baixa velocidade e o obstáculo limita o deslizamento', () => {
    const slow = lightItem('coolers', 1.5);
    slow.fx.update(0, 2);
    assert.ok(slow.meshes[0].quaternion.w > .999);
    assert.ok(slow.meshes[0].position.x - slow.x < .1);
    const blocked = lightItem('coolers', 28, true);
    blocked.fx.update(0, 2);
    assert.ok(blocked.meshes[0].position.x - blocked.x < .9);
});

test('a posição da mesa durante o tombo independe da frequência dos quadros', () => {
    const a = lightItem('tables', 13), b = lightItem('tables', 13);
    for (let i = 0; i < 30; i++) a.fx.update(i / 60, 1 / 60);
    b.fx.update(0, .5);
    assert.ok(a.meshes[0].position.distanceTo(b.meshes[0].position) < 1e-6);
    assert.ok(a.meshes[0].quaternion.angleTo(b.meshes[0].quaternion) < 1e-6);
});
